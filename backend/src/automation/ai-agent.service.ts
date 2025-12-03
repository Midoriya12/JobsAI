import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { Page } from 'puppeteer';
import * as fs from 'fs';

export interface FormField {
  type:
    | 'text'
    | 'email'
    | 'tel'
    | 'textarea'
    | 'select'
    | 'radio'
    | 'checkbox'
    | 'file';
  label: string;
  selector: string;
  required: boolean;
  placeholder?: string;
  value?: string;
}

export interface FormAnalysis {
  fields: FormField[];
  submitButton: {
    selector: string;
    text: string;
  } | null;
  isMultiStep: boolean;
  currentStep?: number;
  totalSteps?: number;
  nextButton?: {
    selector: string;
    text: string;
  };
  requiresCaptcha: boolean;
  platform?: string;
}

export interface ApplicationStrategy {
  approach: string;
  steps: string[];
  estimatedSuccess: number;
  warnings: string[];
}

@Injectable()
export class AIAgentService {
  private readonly logger = new Logger(AIAgentService.name);
  private anthropic: Anthropic | null = null;
  private openai: OpenAI;

  constructor() {
    // Initialize Anthropic if API key is available
    if (process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
      this.logger.log('Anthropic Claude initialized for vision analysis');
    } else {
      this.logger.warn(
        'ANTHROPIC_API_KEY not set. Falling back to OpenAI GPT-4 Vision',
      );
    }

    // Initialize OpenAI (required)
    if (!process.env.OPENAI_API_KEY) {
      this.logger.error(
        'OPENAI_API_KEY not set. AI agent features will be limited.',
      );
    } else {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
    }
  }

  /**
   * Analyzes a job application form using AI vision
   * Takes a screenshot and uses Claude or GPT-4 Vision to understand the form structure
   */
  async analyzeForm(page: Page): Promise<FormAnalysis> {
    try {
      // Take screenshot of the page (viewport only to avoid exceeding Claude's 8000px limit)
      let screenshot = await page.screenshot({
        encoding: 'base64',
        fullPage: false,
        type: 'png',
      });

      // Get HTML content for additional context
      const html = await page.content();
      const url = page.url();

      // Analyze using Claude (preferred) or OpenAI Vision
      try {
        const analysis = this.anthropic
          ? await this.analyzeWithClaude(screenshot, html, url)
          : await this.analyzeWithOpenAI(screenshot, html, url);
        this.logger.log(
          `Form analysis complete: ${analysis.fields.length} fields detected`,
        );
        return analysis;
      } catch (visionError) {
        // Retry with compressed JPEG if vision complained about size/limits
        this.logger.warn(
          `Vision analysis failed, retrying with JPEG: ${visionError}`,
        );
        screenshot = await page.screenshot({
          encoding: 'base64',
          fullPage: false,
          type: 'jpeg',
          quality: 50,
        });
        const analysis = this.anthropic
          ? await this.analyzeWithClaude(screenshot, html, url)
          : await this.analyzeWithOpenAI(screenshot, html, url);
        this.logger.log(
          `Form analysis complete after retry: ${analysis.fields.length} fields detected`,
        );
        return analysis;
      }
    } catch (error) {
      this.logger.error('Error analyzing form:', error);
      throw error;
    }
  }

  /**
   * Uses Claude's vision to analyze the form
   */
  private async analyzeWithClaude(
    screenshot: string,
    html: string,
    url: string,
  ): Promise<FormAnalysis> {
    const prompt = `You are an expert at analyzing job application forms. Analyze this screenshot of a job application form and identify all form fields.

URL: ${url}

For each field, provide:
1. Field type (text, email, tel, textarea, select, radio, checkbox, file)
2. Field label/question
3. CSS selector to locate the field (inspect the HTML and screenshot)
4. Whether it's required
5. Placeholder text if any

Also identify:
- The submit button selector and text
- Whether this is a multi-step form (check for step indicators, "Next" buttons)
- If there's a CAPTCHA present
- The platform (Greenhouse, Lever, Workday, LinkedIn, etc.)

HTML snippet (first 5000 chars):
${html.substring(0, 5000)}

Return your analysis as a JSON object with this structure:
{
  "fields": [
    {
      "type": "email",
      "label": "Email Address",
      "selector": "input[name='email']",
      "required": true,
      "placeholder": "you@example.com"
    }
  ],
  "submitButton": {
    "selector": "button[type='submit']",
    "text": "Submit Application"
  },
  "isMultiStep": false,
  "requiresCaptcha": false,
  "platform": "Greenhouse"
}`;

    if (!this.anthropic) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropic.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/png',
                data: screenshot,
              },
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
        },
      ],
    });

    const content = response.content[0];
    if (content.type === 'text') {
      // Extract JSON from the response
      const jsonMatch = content.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    }

    throw new Error('Failed to parse Claude response');
  }

  /**
   * Uses OpenAI GPT-4 Vision to analyze the form
   */
  private async analyzeWithOpenAI(
    screenshot: string,
    html: string,
    url: string,
  ): Promise<FormAnalysis> {
    const prompt = `You are an expert at analyzing job application forms. Analyze this screenshot of a job application form and identify all form fields.

URL: ${url}

For each field, provide:
1. Field type (text, email, tel, textarea, select, radio, checkbox, file)
2. Field label/question
3. CSS selector to locate the field (inspect the HTML)
4. Whether it's required
5. Placeholder text if any

Also identify:
- The submit button selector and text
- Whether this is a multi-step form (check for step indicators, "Next" buttons)
- If there's a CAPTCHA present
- The platform (Greenhouse, Lever, Workday, LinkedIn, etc.)

HTML snippet (first 5000 chars):
${html.substring(0, 5000)}

Return ONLY a valid JSON object with this structure (no markdown, no explanation):
{
  "fields": [
    {
      "type": "email",
      "label": "Email Address",
      "selector": "input[name='email']",
      "required": true,
      "placeholder": "you@example.com"
    }
  ],
  "submitButton": {
    "selector": "button[type='submit']",
    "text": "Submit Application"
  },
  "isMultiStep": false,
  "requiresCaptcha": false,
  "platform": "Greenhouse"
}`;

    const response = await this.openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:image/png;base64,${screenshot}`,
                detail: 'high',
              },
            },
            {
              type: 'text',
              text: prompt,
            },
          ],
        },
      ],
      max_tokens: 4000,
      temperature: 0.1,
    });

    const content = response.choices[0].message.content;
    if (content) {
      // Extract JSON from the response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    }

    throw new Error('Failed to parse OpenAI response');
  }

  /**
   * Generates a smart application strategy based on the form analysis
   */
  async generateApplicationStrategy(
    formAnalysis: FormAnalysis,
    applicationData: {
      userName: string;
      userEmail: string;
      hasResume: boolean;
      coverLetter?: string;
      userProfile: any;
    },
  ): Promise<ApplicationStrategy> {
    const prompt = `You are an AI agent that fills out job application forms. Given this form analysis and user data, create a step-by-step strategy to successfully submit the application.

Form Analysis:
${JSON.stringify(formAnalysis, null, 2)}

User Data:
- Name: ${applicationData.userName}
- Email: ${applicationData.userEmail}
- Has Resume: ${applicationData.hasResume}
- Has Cover Letter: ${applicationData.coverLetter ? 'Yes' : 'No'}
- Profile: ${JSON.stringify(applicationData.userProfile, null, 2)}

Create a detailed strategy including:
1. The approach to take (direct submission, multi-step, etc.)
2. Step-by-step actions to fill each field
3. Estimated success rate (0-100)
4. Warnings about potential issues (missing fields, CAPTCHAs, etc.)

Return as JSON:
{
  "approach": "description of approach",
  "steps": ["step 1", "step 2", ...],
  "estimatedSuccess": 85,
  "warnings": ["warning 1", ...]
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are an expert at job application automation. Provide strategic guidance in JSON format.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.2,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      return content ? JSON.parse(content) : this.getDefaultStrategy();
    } catch (error) {
      this.logger.error('Error generating strategy:', error);
      return this.getDefaultStrategy();
    }
  }

  /**
   * Intelligently determines the value to fill for a given field
   */
  async determineFieldValue(
    field: FormField,
    userData: any,
  ): Promise<string | null> {
    // Simple rule-based matching first
    const label = field.label.toLowerCase();

    // Name fields
    if (label.includes('first name')) {
      return userData.name?.split(' ')[0] || '';
    }
    if (label.includes('last name')) {
      return userData.name?.split(' ').slice(1).join(' ') || '';
    }
    if (label.includes('full name') || label === 'name') {
      return userData.name || '';
    }

    // Contact fields
    if (label.includes('email')) {
      return userData.email || '';
    }
    if (label.includes('phone') || label.includes('mobile')) {
      return userData.phone || '';
    }

    // Links
    if (label.includes('linkedin')) {
      return userData.linkedinUrl || '';
    }
    if (label.includes('github')) {
      return userData.githubUrl || '';
    }
    if (label.includes('portfolio') || label.includes('website')) {
      return userData.portfolioUrl || '';
    }

    // Work experience
    if (label.includes('current company')) {
      return userData.currentCompany || '';
    }
    if (label.includes('current title') || label.includes('current role')) {
      return userData.currentTitle || '';
    }
    if (
      label.includes('years of experience') ||
      label.includes('years experience')
    ) {
      return userData.yearsExperience?.toString() || '';
    }

    // Location
    if (label.includes('location') || label.includes('city')) {
      return userData.preferredLocations?.[0] || '';
    }

    // Authorization
    if (
      label.includes('authorization') ||
      label.includes('visa') ||
      label.includes('work status')
    ) {
      return userData.workAuthorization || '';
    }

    // Salary
    if (label.includes('salary') || label.includes('compensation')) {
      return userData.salaryExpectation?.toString() || '';
    }

    // Use AI for complex/unknown fields
    if (this.openai) {
      try {
        const aiValue = await this.getAIFieldValue(field, userData);
        if (aiValue) return aiValue;
      } catch (error) {
        this.logger.warn(
          `AI field value determination failed for ${field.label}`,
        );
      }
    }

    return null;
  }

  /**
   * Uses AI to determine the appropriate value for a complex field
   */
  private async getAIFieldValue(
    field: FormField,
    userData: any,
  ): Promise<string | null> {
    const prompt = `Given this job application field and user data, what value should be filled?

Field: "${field.label}"
Field Type: ${field.type}
Required: ${field.required}
Placeholder: ${field.placeholder || 'none'}

User Data:
${JSON.stringify(userData, null, 2)}

If you can determine an appropriate value, return ONLY the value (no explanation).
If you cannot determine a value, return "NULL".

Examples:
- For "Why do you want this job?" - return a brief enthusiastic statement
- For "How did you hear about us?" - return "Online job board" or similar
- For checkboxes about terms - return "true" or "false"`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 200,
      });

      const value = response.choices[0].message.content?.trim();
      return value && value !== 'NULL' ? value : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Generates AI-powered answers for custom application questions
   * Uses job description and user profile/resume for context
   */
  async generateContextualAnswer(
    field: {
      label: string;
      type: string;
      required: boolean;
      placeholder?: string;
      options?: Array<{ value: string; label: string }>;
    },
    context: {
      jobTitle: string;
      company: string;
      jobDescription: string;
      userProfile: any;
      resumeText?: string;
    },
  ): Promise<{ answer: string; confidence: number; reasoning: string }> {
    const label = field.label.toLowerCase();

    // Build a comprehensive prompt with all context
    const prompt = `You are an expert job application assistant. Generate a compelling, authentic answer for this application question.

## Job Details
- Position: ${context.jobTitle}
- Company: ${context.company}
- Job Description:
${context.jobDescription?.substring(0, 3000) || 'Not provided'}

## Applicant Profile
${JSON.stringify(context.userProfile, null, 2)}

${context.resumeText ? `## Resume Content (excerpt):\n${context.resumeText.substring(0, 2000)}` : ''}

## Question to Answer
Field Label: "${field.label}"
Field Type: ${field.type}
Required: ${field.required}
${field.placeholder ? `Placeholder/Hint: ${field.placeholder}` : ''}
${field.options?.length ? `Options: ${field.options.map(o => o.label).join(', ')}` : ''}

## Instructions
1. Generate a professional, authentic answer that:
   - Directly addresses the question
   - Highlights relevant experience from the profile/resume
   - Shows genuine interest in the specific role and company
   - Is appropriately concise (1-3 sentences for short answers, 2-4 paragraphs for essays)
   - Avoids generic platitudes and clichés

2. For select/radio fields with options, return the EXACT value from the options list that best matches.

3. For checkbox fields, return "true" or "false".

4. For "How did you hear about us?" type questions, return "Online job board" or "Company website".

5. For salary expectations, use the user's stated expectation or a reasonable range based on the role.

Return your response as JSON:
{
  "answer": "Your generated answer here",
  "confidence": 0.85,
  "reasoning": "Brief explanation of why this answer is appropriate"
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are an expert career coach and job application specialist. Generate authentic, compelling answers that showcase the applicant\'s qualifications while being honest and professional. Always return valid JSON.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.4,
        max_tokens: 1000,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      if (content) {
        const result = JSON.parse(content);
        this.logger.log(`AI generated answer for "${field.label}" with confidence ${result.confidence}`);
        return {
          answer: result.answer || '',
          confidence: result.confidence || 0.5,
          reasoning: result.reasoning || 'AI-generated response',
        };
      }
    } catch (error) {
      this.logger.error(`Error generating contextual answer for "${field.label}":`, error);
    }

    return {
      answer: '',
      confidence: 0,
      reasoning: 'Failed to generate answer',
    };
  }

  /**
   * Batch generate answers for multiple fields
   * More efficient than calling generateContextualAnswer for each field
   */
  async generateAnswersForFields(
    fields: Array<{
      name: string;
      label: string;
      type: string;
      required: boolean;
      placeholder?: string;
      options?: Array<{ value: string; label: string }>;
    }>,
    context: {
      jobTitle: string;
      company: string;
      jobDescription: string;
      userProfile: any;
      resumeText?: string;
    },
  ): Promise<Record<string, { answer: string; confidence: number }>> {
    const results: Record<string, { answer: string; confidence: number }> = {};

    // First, try rule-based matching for common fields
    for (const field of fields) {
      const ruleBasedValue = await this.determineFieldValue(
        {
          type: field.type as any,
          label: field.label,
          selector: '',
          required: field.required,
          placeholder: field.placeholder,
        },
        context.userProfile,
      );

      if (ruleBasedValue) {
        results[field.name] = { answer: ruleBasedValue, confidence: 0.95 };
      }
    }

    // For remaining fields, use AI
    const fieldsNeedingAI = fields.filter(f => !results[f.name]);

    if (fieldsNeedingAI.length === 0) {
      return results;
    }

    // Generate AI answers for remaining fields (in parallel for efficiency)
    const aiPromises = fieldsNeedingAI.map(async (field) => {
      const result = await this.generateContextualAnswer(field, context);
      return { name: field.name, ...result };
    });

    const aiResults = await Promise.all(aiPromises);

    for (const result of aiResults) {
      if (result.answer) {
        results[result.name] = {
          answer: result.answer,
          confidence: result.confidence,
        };
      }
    }

    this.logger.log(`Generated answers for ${Object.keys(results).length}/${fields.length} fields`);
    return results;
  }

  /**
   * Analyzes an error and suggests recovery actions
   */
  async analyzeError(
    screenshot: string,
    errorMessage: string,
    page: Page,
  ): Promise<{
    errorType: string;
    suggestedActions: string[];
    canRecover: boolean;
  }> {
    try {
      const html = await page.content();
      const url = page.url();

      const prompt = `An error occurred while submitting a job application. Analyze the screenshot and suggest recovery actions.

URL: ${url}
Error Message: ${errorMessage}

HTML snippet:
${html.substring(0, 3000)}

Determine:
1. What type of error is this? (validation, CAPTCHA, timeout, auth required, etc.)
2. Can we recover from this error automatically?
3. What actions should we take to recover?

Return as JSON:
{
  "errorType": "validation_error",
  "suggestedActions": ["Fill the missing required field", "Click submit again"],
  "canRecover": true
}`;

      const model = this.anthropic ? 'claude' : 'gpt-4o-mini';
      let response: any;

      if (this.anthropic) {
        response = await this.anthropic.messages.create({
          model: 'claude-sonnet-4-5',
          max_tokens: 2000,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: 'image/png',
                    data: screenshot,
                  },
                },
                {
                  type: 'text',
                  text: prompt,
                },
              ],
            },
          ],
        });

        const content = response.content[0];
        if (content.type === 'text') {
          const jsonMatch = content.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
          }
        }
      } else if (this.openai) {
        response = await this.openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/png;base64,${screenshot}`,
                    detail: 'high',
                  },
                },
                {
                  type: 'text',
                  text: prompt,
                },
              ],
            },
          ],
          max_tokens: 2000,
        });

        const content = response.choices[0].message.content;
        if (content) {
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
          }
        }
      }
    } catch (error) {
      this.logger.error('Error analyzing error:', error);
    }

    return {
      errorType: 'unknown',
      suggestedActions: [],
      canRecover: false,
    };
  }

  private getDefaultStrategy(): ApplicationStrategy {
    return {
      approach: 'Standard form submission',
      steps: [
        'Fill in basic contact information',
        'Upload resume if required',
        'Fill cover letter if available',
        'Submit application',
      ],
      estimatedSuccess: 50,
      warnings: ['Limited information available for strategy generation'],
    };
  }
}
