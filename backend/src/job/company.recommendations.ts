import { AtsType } from '@prisma/client';

export interface CompanySeed {
  name: string;
  careersUrl?: string;
  atsType: AtsType;
  greenhouseBoard?: string;
  leverSite?: string;
  workdayTenant?: string;
  ashbyOrgId?: string;
}

const norm = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export const RECOMMENDED_COMPANIES: CompanySeed[] = [
  // Greenhouse-heavy companies
  {
    name: 'Stripe',
    careersUrl: 'https://boards.greenhouse.io/stripe',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'stripe',
  },
  {
    name: 'OpenAI',
    careersUrl: 'https://jobs.ashbyhq.com/openai',
    atsType: AtsType.ASHBY,
    ashbyOrgId: 'openai',
  },
  {
    name: 'Anthropic',
    careersUrl: 'https://boards.greenhouse.io/anthropic',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'anthropic',
  },
  {
    name: 'Figma',
    careersUrl: 'https://boards.greenhouse.io/figma',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'figma',
  },
  {
    name: 'Notion',
    careersUrl: 'https://jobs.ashbyhq.com/notion',
    atsType: AtsType.ASHBY,
    ashbyOrgId: 'notion',
  },
  {
    name: 'GitLab',
    careersUrl: 'https://boards.greenhouse.io/gitlab',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'gitlab',
  },
  {
    name: 'Reddit',
    careersUrl: 'https://boards.greenhouse.io/reddit',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'reddit',
  },
  {
    name: 'Discord',
    careersUrl: 'https://boards.greenhouse.io/discord',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'discord',
  },
  {
    name: 'Robinhood',
    careersUrl: 'https://boards.greenhouse.io/robinhood',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'robinhood',
  },
  {
    name: 'Plaid',
    careersUrl: 'https://jobs.lever.co/plaid',
    atsType: AtsType.LEVER,
    leverSite: 'plaid',
  },
  {
    name: 'Benchling',
    careersUrl: 'https://boards.greenhouse.io/benchling',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'benchling',
  },
  {
    name: 'Linear',
    careersUrl: 'https://boards.greenhouse.io/linear',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'linear',
  },
  {
    name: 'Zapier',
    careersUrl: 'https://boards.greenhouse.io/zapier',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'zapier',
  },
  {
    name: 'Retool',
    careersUrl: 'https://boards.greenhouse.io/retool',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'retool',
  },
  {
    name: 'Mercury',
    careersUrl: 'https://boards.greenhouse.io/mercury',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'mercury',
  },
  {
    name: 'Vercel',
    careersUrl: 'https://boards.greenhouse.io/vercel',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'vercel',
  },
  {
    name: 'Duolingo',
    careersUrl: 'https://boards.greenhouse.io/duolingo',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'duolingo',
  },
  {
    name: 'Instacart',
    careersUrl: 'https://boards.greenhouse.io/instacart',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'instacart',
  },
  {
    name: 'Scale AI',
    careersUrl: 'https://boards.greenhouse.io/scaleai',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'scaleai',
  },
  {
    name: 'Databricks',
    careersUrl: 'https://boards.greenhouse.io/databricks',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'databricks',
  },
  {
    name: 'Coinbase',
    careersUrl: 'https://boards.greenhouse.io/coinbase',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'coinbase',
  },
  {
    name: 'Rippling',
    careersUrl: 'https://www.rippling.com/careers',
    atsType: AtsType.UNKNOWN,
    // Rippling uses a custom careers portal - cannot scrape via standard ATS APIs
  },
  {
    name: 'Brex',
    careersUrl: 'https://boards.greenhouse.io/brex',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'brex',
  },
  {
    name: 'Palantir',
    careersUrl: 'https://jobs.lever.co/palantir',
    atsType: AtsType.LEVER,
    leverSite: 'palantir',
  },
  {
    name: 'Snowflake',
    careersUrl: 'https://jobs.ashbyhq.com/snowflake',
    atsType: AtsType.ASHBY,
    ashbyOrgId: 'snowflake',
  },
  {
    name: 'MongoDB',
    careersUrl: 'https://boards.greenhouse.io/mongodb',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'mongodb',
  },
  {
    name: 'Canva',
    careersUrl: 'https://www.lifeatcanva.com/en/jobs/',
    atsType: AtsType.UNKNOWN,
    // Canva uses a custom careers portal - cannot scrape via standard ATS APIs
  },
  {
    name: 'Asana',
    careersUrl: 'https://boards.greenhouse.io/asana',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'asana',
  },
  {
    name: 'Atlassian',
    careersUrl: 'https://www.atlassian.com/company/careers',
    atsType: AtsType.UNKNOWN,
    // Atlassian uses iCIMS - unsupported ATS
  },
  {
    name: 'Shopify',
    careersUrl: 'https://www.shopify.com/careers',
    atsType: AtsType.UNKNOWN,
    // Shopify uses a custom careers portal - cannot scrape via standard ATS APIs
  },
  {
    name: 'Twilio',
    careersUrl: 'https://boards.greenhouse.io/twilio',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'twilio',
  },
  {
    name: 'Dropbox',
    careersUrl: 'https://boards.greenhouse.io/dropbox',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'dropbox',
  },
  {
    name: 'Lyft',
    careersUrl: 'https://boards.greenhouse.io/lyft',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'lyft',
  },
  {
    name: 'Airtable',
    careersUrl: 'https://boards.greenhouse.io/airtable',
    atsType: AtsType.GREENHOUSE,
    greenhouseBoard: 'airtable',
  },

  // Ashby
  {
    name: 'Ramp',
    careersUrl: 'https://jobs.ashbyhq.com/ramp',
    atsType: AtsType.ASHBY,
    ashbyOrgId: 'ramp',
  },

  // Workday tenants (high confidence)
  {
    name: 'Airbnb',
    careersUrl: 'https://airbnb.wd1.myworkdayjobs.com/airbnb',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'airbnb',
  },
  {
    name: 'Uber',
    careersUrl: 'https://uber.wd5.myworkdayjobs.com/uber',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'uber',
  },
  {
    name: 'DoorDash',
    careersUrl: 'https://doordash.wd1.myworkdayjobs.com/DoorDash',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'doordash',
  },
  {
    name: 'Google',
    careersUrl: 'https://careers.google.com',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'google',
  },
  {
    name: 'Meta',
    careersUrl: 'https://www.metacareers.com',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'facebook',
  },
  {
    name: 'Amazon',
    careersUrl: 'https://www.amazon.jobs',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'amazon',
  },
  {
    name: 'Apple',
    careersUrl: 'https://jobs.apple.com',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'apple',
  },
  {
    name: 'Microsoft',
    careersUrl: 'https://careers.microsoft.com',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'microsoft',
  },
  {
    name: 'Netflix',
    careersUrl: 'https://jobs.netflix.com',
    atsType: AtsType.WORKDAY,
    workdayTenant: 'netflix',
  },
];

export const RECOMMENDED_COMPANY_MAP: Record<string, CompanySeed> =
  RECOMMENDED_COMPANIES.reduce(
    (acc, company) => {
      acc[norm(company.name)] = company;
      return acc;
    },
    {} as Record<string, CompanySeed>,
  );

export const normalizeCompanyName = norm;
