/**
 * CLI Test Utility for Form Inspector
 *
 * Usage:
 *   npx ts-node src/automation/test-form-inspector.ts <job_url>
 *
 * Example:
 *   npx ts-node src/automation/test-form-inspector.ts "https://boards.greenhouse.io/embed/job_app?for=databricks&token=123"
 *
 * This utility helps debug the AI agent by:
 * - Inspecting a job application form
 * - Validating selectors work
 * - Testing field value generation
 * - Showing detailed output for debugging
 */

import { FormInspectorService } from './form-inspector.service';
import { PuppeteerService } from './puppeteer.service';
import { AtsDetectorService } from '../job/ats-detector.service';
import { ApplicationOrchestratorService } from './application-orchestrator.service';
import { AIAgentService } from './ai-agent.service';

async function testFormInspector(url: string) {
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║         JobsAI Form Inspector Test Utility v2.0               ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  const puppeteer = new PuppeteerService();
  const atsDetector = new AtsDetectorService();
  const aiAgent = new AIAgentService();
  const orchestrator = new ApplicationOrchestratorService(aiAgent);
  const inspector = new FormInspectorService(puppeteer, atsDetector);

  console.log(`🔍 Inspecting: ${url}\n`);

  try {
    // Phase 1: Inspect form
    console.log('━━━ PHASE 1: Form Inspection ━━━\n');
    const startTime = Date.now();
    const schema = await inspector.inspect(url);
    const inspectTime = Date.now() - startTime;

    console.log(`✅ Inspection complete in ${inspectTime}ms\n`);
    console.log(`📊 Results:`);
    console.log(`   • Fields found: ${schema.fields.length}`);
    console.log(`   • ATS type: ${schema.atsType || 'unknown'}`);
    console.log(`   • Requires CAPTCHA: ${schema.requiresCaptcha ? '❌ Yes' : '✅ No'}`);
    console.log(`   • Submit button: ${schema.submitButton ? '✅ Found' : '❌ Not found'}`);
    console.log(`   • Phases attempted: ${schema.debugInfo?.attemptsMade.length || 0}\n`);

    if (schema.fields.length === 0) {
      console.error('❌ ERROR: No fields detected!');
      console.log('\nDebug info:');
      console.log(`   • Page title: ${schema.debugInfo?.pageTitle}`);
      console.log(`   • Form containers found: ${schema.debugInfo?.formContainersFound}`);
      console.log(`   • Attempts: ${schema.debugInfo?.attemptsMade.join(' → ')}`);
      process.exit(1);
    }

    // Phase 2: Show field details
    console.log('━━━ PHASE 2: Field Details ━━━\n');

    const methodCounts: Record<string, number> = {};
    const genericLabelFields: string[] = [];

    schema.fields.forEach((field, idx) => {
      const method = field.labelDetectionMethod || 'unknown';
      methodCounts[method] = (methodCounts[method] || 0) + 1;

      console.log(`${idx + 1}. ${field.label}`);
      console.log(`   Name: ${field.name}`);
      console.log(`   Type: ${field.type}${field.required ? ' (required)' : ''}`);
      console.log(`   Selector: ${field.selector}`);
      console.log(`   Label detection: ${method}`);
      if (field.placeholder) console.log(`   Placeholder: ${field.placeholder}`);
      if (field.hint) console.log(`   Hint: ${field.hint}`);
      if (field.options) console.log(`   Options: ${field.options.map(o => o.label).join(', ')}`);
      console.log('');

      // Track generic labels
      if (field.label.match(/^field_\d+$/i) || field.label === field.name) {
        genericLabelFields.push(`${field.name} (method: ${method})`);
      }
    });

    console.log('\n📈 Label Detection Method Summary:');
    Object.entries(methodCounts)
      .sort((a, b) => b[1] - a[1])
      .forEach(([method, count]) => {
        const percentage = ((count / schema.fields.length) * 100).toFixed(1);
        console.log(`   • ${method}: ${count} fields (${percentage}%)`);
      });

    if (genericLabelFields.length > 0) {
      console.log('\n⚠️  Fields with generic labels (may need manual review):');
      genericLabelFields.forEach(f => console.log(`   - ${f}`));
    }

    // Phase 3: Validate selectors
    console.log('\n━━━ PHASE 3: Selector Validation ━━━\n');
    console.log('Opening page to validate selectors...');

    const page = await puppeteer.newPage();
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

    let validSelectors = 0;
    let invalidSelectors = 0;

    for (const field of schema.fields) {
      try {
        const el = await page.$(field.selector);
        if (el) {
          validSelectors++;
          console.log(`✅ ${field.label}`);
        } else {
          invalidSelectors++;
          console.error(`❌ ${field.label} - selector not found: ${field.selector}`);
        }
      } catch (error) {
        invalidSelectors++;
        console.error(`❌ ${field.label} - invalid selector: ${field.selector}`);
      }
    }

    await page.close();

    console.log(`\n📊 Selector Validation: ${validSelectors}/${schema.fields.length} valid (${((validSelectors / schema.fields.length) * 100).toFixed(1)}%)`);

    if (invalidSelectors > 0) {
      console.log(`⚠️  Warning: ${invalidSelectors} selectors are invalid. Form autofill may fail for these fields.`);
    }

    // Phase 4: Test field value generation (mock profile)
    console.log('\n━━━ PHASE 4: Field Value Generation (Mock Profile) ━━━\n');

    const mockProfile = {
      fullName: 'John Doe',
      email: 'john.doe@example.com',
      phone: '+1 (555) 123-4567',
      location: 'San Francisco, CA',
      workAuthorization: 'US Citizen',
      visaSponsorshipNeeded: false,
      openToRelocation: true,
      preferredLocations: ['San Francisco, CA', 'Remote'],
      salaryExpectation: 150000,
      github: 'https://github.com/johndoe',
      linkedin: 'https://linkedin.com/in/johndoe',
      portfolioUrl: 'https://johndoe.dev',
      defaultResumeUrl: 'https://example.com/resume.pdf',
      qna: {
        why_this_role: 'I am passionate about building innovative products and your company\'s mission resonates with my career goals.',
        tell_me_about_yourself: 'I am a full-stack engineer with 5 years of experience building scalable web applications.',
        strengths: 'Problem-solving, team collaboration, and rapid prototyping.',
        project_highlight: 'Built a real-time collaboration platform that scaled to 100K users.',
      },
    };

    const mockJob = {
      title: 'Senior Software Engineer',
      company: 'Test Company',
      description: 'We are looking for an experienced engineer to join our team...',
    };

    const prepared = await orchestrator.prepareFieldValues({
      job: mockJob,
      profile: mockProfile,
      formSchema: schema,
    });

    console.log(`✅ Generated values for ${Object.keys(prepared.fieldValues).length} fields\n`);

    let filledCount = 0;
    let placeholderCount = 0;
    let emptyCount = 0;

    schema.fields.forEach((field) => {
      const value = prepared.fieldValues[field.name];
      if (!value) {
        emptyCount++;
        console.log(`❌ ${field.label}: (empty)`);
      } else if (value === '__NEEDS_USER_INPUT__') {
        placeholderCount++;
        console.log(`⚠️  ${field.label}: ${value}`);
      } else {
        filledCount++;
        const displayValue = value.length > 80 ? value.substring(0, 80) + '...' : value;
        console.log(`✅ ${field.label}: ${displayValue}`);
      }
    });

    console.log(`\n📊 Field Value Coverage:`);
    console.log(`   • Filled: ${filledCount}/${schema.fields.length} (${((filledCount / schema.fields.length) * 100).toFixed(1)}%)`);
    console.log(`   • Need user input: ${placeholderCount}/${schema.fields.length}`);
    console.log(`   • Empty: ${emptyCount}/${schema.fields.length}`);

    if (prepared.aiGeneratedFields && prepared.aiGeneratedFields.length > 0) {
      console.log(`\n🤖 AI-generated fields: ${prepared.aiGeneratedFields.join(', ')}`);
    }

    // Final summary
    console.log('\n━━━ SUMMARY ━━━\n');
    console.log(`✅ Form inspection: SUCCESS`);
    console.log(`✅ Selector validation: ${validSelectors}/${schema.fields.length} valid`);
    console.log(`✅ Field value generation: ${filledCount}/${schema.fields.length} filled`);
    console.log(`\n🎉 Test complete! The AI agent should work for this job URL.`);

    if (invalidSelectors > 0 || placeholderCount > schema.fields.length * 0.3) {
      console.log(`\n⚠️  Warnings:`);
      if (invalidSelectors > 0) {
        console.log(`   • ${invalidSelectors} invalid selectors may cause autofill issues`);
      }
      if (placeholderCount > schema.fields.length * 0.3) {
        console.log(`   • ${placeholderCount} fields need user input (>30%)`);
      }
    }

  } catch (error: any) {
    console.error('\n❌ ERROR:', error.message);
    console.error('\nStack trace:', error.stack);
    process.exit(1);
  } finally {
    await puppeteer.onModuleDestroy();
  }
}

// CLI entry point
const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: npx ts-node src/automation/test-form-inspector.ts <job_url>');
  console.error('\nExample:');
  console.error('  npx ts-node src/automation/test-form-inspector.ts "https://boards.greenhouse.io/databricks"');
  process.exit(1);
}

const url = args[0];
testFormInspector(url).catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
