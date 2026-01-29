import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import OpenAI from 'openai';
import { FormField, FormSchema } from './form-inspector.service';
import { AIAgentService } from './ai-agent.service';

export interface ApplicationProfileData {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  workAuthorization?: string | null;
  visaSponsorshipNeeded?: boolean | null;
  openToRelocation?: boolean | null;
  preferredLocations?: string[] | null;
  salaryExpectation?: number | null;
  github?: string | null;
  linkedin?: string | null;
  portfolioUrl?: string | null;
  defaultResumeUrl?: string | null;
  qna?: Record<string, string | null> | null;
}

export interface PreparedDraft {
  fieldValues: Record<string, string>;
  llmPrompt: string;
  llmRaw?: any;
  aiGeneratedFields?: string[];  // Track which fields were AI-generated
}

@Injectable()
export class ApplicationOrchestratorService {
  private readonly logger = new Logger(ApplicationOrchestratorService.name);
  private readonly openai: OpenAI | null;

  constructor(
    @Inject(forwardRef(() => AIAgentService))
    private readonly aiAgent: AIAgentService,
  ) {
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    } else {
      this.logger.warn(
        'OPENAI_API_KEY not set, orchestrator will use heuristic mapping only.',
      );
      this.openai = null;
    }
  }

  async prepareFieldValues(input: {
   job: { title: string; company: string; description?: string };
   profile: ApplicationProfileData;
   formSchema: FormSchema;
  }): Promise<PreparedDraft> {
    const normalizedProfile = this.normalizeProfile(input.profile);
    const fallbackValues = this.heuristicMapping(
      input.formSchema.fields,
      normalizedProfile,
    );
    let llmRaw: any = null;
    let llmValues: Record<string, string> = {};
    let prompt = '';
    const aiGeneratedFields: string[] = [];

    if (this.openai) {
      prompt = this.buildPrompt(input, fallbackValues);
      try {
        const completion = await this.openai.chat.completions.create({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content:
                'You are an assistant that prepares safe, truthful form field values for job applications. Never guess sensitive data. Use "__NEEDS_USER_INPUT__" when unsure.',
            },
            { role: 'user', content: prompt },
          ],
        });

        const content = completion.choices[0].message.content;
        if (content) {
          llmRaw = JSON.parse(content);
          llmValues = llmRaw.field_values || {};
        }
      } catch (error) {
        this.logger.warn(
          `LLM mapping failed, using heuristics only: ${error.message}`,
        );
      }
    }

    const merged: Record<string, string> = { ...fallbackValues, ...llmValues };

    // Find fields that still need values and use AI contextual generation
    const fieldsNeedingAI = input.formSchema.fields.filter(field => {
      const key = this.getKeyForField(field);
      const value = merged[key];
      // Need AI for: empty values, placeholder values, or complex question fields
      return !value ||
             value === '__NEEDS_USER_INPUT__' ||
             this.isComplexQuestionField(field);
    });

    if (fieldsNeedingAI.length > 0 && this.aiAgent) {
      this.logger.log(`Using AI to generate answers for ${fieldsNeedingAI.length} complex fields`);

      try {
        const aiAnswers = await this.aiAgent.generateAnswersForFields(
          fieldsNeedingAI.map(f => ({
            name: this.getKeyForField(f),
            label: f.label,
            type: f.type,
            required: f.required,
            placeholder: f.placeholder,
            options: f.options,
          })),
          {
            jobTitle: input.job.title,
            company: input.job.company,
            jobDescription: input.job.description || '',
            userProfile: normalizedProfile,
          },
        );

        // Merge AI answers, but only if confidence is high enough
        for (const [fieldName, result] of Object.entries(aiAnswers)) {
          if (result.answer && result.confidence >= 0.6) {
            merged[fieldName] = result.answer;
            aiGeneratedFields.push(fieldName);
            this.logger.log(`AI generated answer for "${fieldName}" (confidence: ${result.confidence})`);
          }
        }
      } catch (error) {
        this.logger.warn(`AI contextual generation failed: ${error.message}`);
      }
    }

    // Final pass: ensure placeholders for any required fields still not filled
    for (const field of input.formSchema.fields) {
      const key = this.getKeyForField(field);
      if ((!merged[key] || merged[key] === '__NEEDS_USER_INPUT__') && field.required) {
        merged[key] =
          field.type === 'select' || field.type === 'checkbox' || field.type === 'radio'
            ? ''
            : '__NEEDS_USER_INPUT__';
      }
    }

    return {
      fieldValues: merged,
      llmPrompt: prompt,
      llmRaw,
      aiGeneratedFields,
    };
  }

  /**
   * Determines if a field is a complex question that benefits from AI generation
   */
  private isComplexQuestionField(field: FormField): boolean {
    const label = field.label.toLowerCase();
    const complexPatterns = [
      'why', 'how', 'what', 'describe', 'explain', 'tell us',
      'cover letter', 'motivation', 'interest', 'experience',
      'challenge', 'achievement', 'goal', 'strength', 'weakness',
      'project', 'contribution', 'impact', 'leadership',
    ];
    return field.type === 'textarea' ||
           complexPatterns.some(pattern => label.includes(pattern));
  }

  private buildPrompt(
    input: {
      job: { title: string; company: string; description?: string };
      profile: ApplicationProfileData;
      formSchema: FormSchema;
    },
    seedValues: Record<string, string>,
  ): string {
    const profile = input.profile;
    const formFields = input.formSchema.fields.map((f) => ({
      name: f.name,
      label: f.label,
      type: f.type,
      required: f.required,
      selector: f.selector,
      placeholder: f.placeholder,
    }));

    return `Prepare field values for a job application. Rules:
- Use truthful data from the profile only.
- If a value is unknown or legally risky, set it to "__NEEDS_USER_INPUT__".
- Never attempt to fill CAPTCHA, password, or MFA fields.
- Keep answers brief and professional.

Job:
- Title: ${input.job.title}
- Company: ${input.job.company}
- Description (truncated): ${(input.job.description || '').slice(0, 1200)}

Profile:
${JSON.stringify(profile, null, 2)}

Form fields:
${JSON.stringify(formFields, null, 2)}

Seed values (heuristics):
${JSON.stringify(seedValues, null, 2)}

Return JSON with a single key "field_values" whose value is an object mapping field names/selectors to strings.`;
  }

  private heuristicMapping(
    fields: FormField[],
    profile: ApplicationProfileData,
  ): Record<string, string> {
    const values: Record<string, string> = {};
    const phoneNormalized = profile.phone ? profile.phone.replace(/[^\d+]/g, '') : '';
    const isSelectLike = (field: FormField) =>
      field.type === 'select' || field.type === 'checkbox' || field.type === 'radio';

    for (const field of fields) {
      const key = this.getKeyForField(field);
      const label = `${field.label}`.toLowerCase();
      const placeholder = (field.placeholder || '').toLowerCase();
      const combined = `${label} ${placeholder}`;

      if (combined.includes('email')) {
        values[key] = profile.email || '';
        continue;
      }
      if (combined.includes('phone') || combined.includes('mobile')) {
        values[key] = phoneNormalized || '';
        continue;
      }
      if (combined.includes('name')) {
        values[key] = profile.fullName || '';
        continue;
      }
      if (combined.includes('linkedin')) {
        values[key] = profile.linkedin || '';
        continue;
      }
      if (combined.includes('github')) {
        values[key] = profile.github || '';
        continue;
      }
      if (combined.includes('portfolio') || combined.includes('website')) {
        values[key] = profile.portfolioUrl || '';
        continue;
      }
      if (combined.includes('location') || combined.includes('city')) {
        values[key] = profile.location || profile.preferredLocations?.[0] || '';
        continue;
      }
      if (combined.includes('authorization') || combined.includes('visa')) {
        values[key] = profile.workAuthorization || '';
        continue;
      }
      if (combined.includes('relocation')) {
        values[key] = profile.openToRelocation ? 'Yes' : 'No';
        continue;
      }
      if (combined.includes('sponsorship')) {
        values[key] = profile.visaSponsorshipNeeded ? 'Yes' : 'No';
        continue;
      }
      if (combined.includes('salary') || combined.includes('compensation')) {
        values[key] = profile.salaryExpectation
          ? `$${profile.salaryExpectation}`
          : '__NEEDS_USER_INPUT__';
        continue;
      }
      if (combined.includes('why') && combined.includes('role')) {
        values[key] =
          profile.qna?.['why_this_role'] ||
          profile.qna?.['whyThisRole'] ||
          '__NEEDS_USER_INPUT__';
        continue;
      }
      if (
        combined.includes('tell me about yourself') ||
        combined.includes('about yourself')
      ) {
        values[key] =
          profile.qna?.['tell_me_about_yourself'] ||
          profile.qna?.['about'] ||
          '__NEEDS_USER_INPUT__';
        continue;
      }
      if (combined.includes('strength')) {
        values[key] = profile.qna?.['strengths'] || '__NEEDS_USER_INPUT__';
        continue;
      }
      if (combined.includes('project')) {
        values[key] =
          profile.qna?.['project_highlight'] || '__NEEDS_USER_INPUT__';
        continue;
      }

      // Demographics / compliance: set to blank or Prefer not to say if present
      if (
        isSelectLike(field) &&
        (combined.includes('gender') ||
          combined.includes('ethnic') ||
          combined.includes('race') ||
          combined.includes('sexual') ||
          combined.includes('orientation') ||
          combined.includes('disability') ||
          combined.includes('veteran') ||
          combined.includes('demographic'))
      ) {
        const prefer = this.pickPreferNotToSay(field.options || []);
        values[key] = prefer || '';
        continue;
      }
    }

    return values;
  }

  /**
   * Normalize and harden profile values to reduce hallucinations
   */
  private normalizeProfile(profile: ApplicationProfileData): ApplicationProfileData {
    const cleaned = { ...(profile || {}) };
    if (cleaned.phone) {
      cleaned.phone = cleaned.phone.replace(/[^\d+]/g, '');
    }
    return cleaned;
  }

  private getKeyForField(field: FormField): string {
    // CRITICAL: Must match form inspector's 'name' field exactly
    // Form inspector always sets name = el.name || el.id || `field_${idx}`
    // So this will never be empty
    return field.name;
  }

  private pickPreferNotToSay(
    options: Array<{ value?: string; label?: string }> | undefined,
  ): string | null {
    if (!options) return null;
    const lowered = options.map((o) => (o.label || o.value || '').toLowerCase());
    const idx = lowered.findIndex(
      (opt) =>
        opt.includes('prefer not') ||
        opt.includes('decline') ||
        opt.includes('do not wish') ||
        opt.includes('not say'),
    );
    if (idx === -1) return null;
    const orig = options[idx];
    return orig?.value || orig?.label || null;
  }
}
