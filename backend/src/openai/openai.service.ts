import { Injectable, Logger } from '@nestjs/common';
import OpenAI from 'openai';

@Injectable()
export class OpenAIService {
  private readonly logger = new Logger(OpenAIService.name);
  private openai: OpenAI;

  constructor() {
    if (!process.env.OPENAI_API_KEY) {
      this.logger.warn('OPENAI_API_KEY not set. AI features will be disabled.');
    } else {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
    }
  }

  async generateCoverLetter(
    jobTitle: string,
    companyName: string,
    jobDescription: string,
    userBackground: string,
  ): Promise<string> {
    if (!this.openai) {
      throw new Error('OpenAI API key not configured');
    }

    try {
      const prompt = `Write a professional cover letter for a job application.

Job Title: ${jobTitle}
Company: ${companyName}
Job Description: ${jobDescription.substring(0, 1000)}

Candidate Background: ${userBackground}

Write a concise, personalized cover letter (3-4 paragraphs) that:
1. Expresses enthusiasm for the role
2. Highlights relevant skills and experience
3. Explains why the candidate is a good fit
4. Maintains a professional yet engaging tone

Do not include address blocks or formal letter headers. Just write the body of the cover letter.`;

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are an expert career counselor writing compelling cover letters.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      return completion.choices[0].message.content?.trim() || '';
    } catch (error) {
      this.logger.error('Error generating cover letter:', error);
      throw new Error('Failed to generate cover letter');
    }
  }

  async generateJobEmbedding(jobDescription: string): Promise<number[] | null> {
    if (!this.openai) {
      throw new Error('OpenAI API key not configured');
    }

    try {
      const response = await this.openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: jobDescription.substring(0, 8000), // Limit to 8k chars
      });

      return response.data[0].embedding;
    } catch (error) {
      this.logger.error('Error generating embedding:', error);
      return null;
    }
  }

  async generateResumeEmbedding(resumeText: string): Promise<number[] | null> {
    return this.generateJobEmbedding(resumeText);
  }

  async extractResumeData(resumeText: string): Promise<{
    name?: string;
    email?: string;
    phone?: string;
    skills?: string[];
    experience?: string;
  }> {
    if (!this.openai) {
      throw new Error('OpenAI API key not configured');
    }

    try {
      const prompt = `Extract the following information from this resume:
- Full name
- Email address
- Phone number
- List of skills/technologies
- Brief summary of work experience (2-3 sentences)

Resume:
${resumeText.substring(0, 4000)}

Respond in JSON format with keys: name, email, phone, skills (array), experience (string)`;

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        response_format: { type: 'json_object' },
      });

      const content = completion.choices[0].message.content;
      return content ? JSON.parse(content) : {};
    } catch (error) {
      this.logger.error('Error extracting resume data:', error);
      return {};
    }
  }
}
