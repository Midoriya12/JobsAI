import { PrismaClient } from '@prisma/client';
import * as cheerio from 'cheerio';

const prisma = new PrismaClient();

async function testIndeedScraper() {
    console.log('Testing Indeed scraper...');

    try {
        // Fetch Indeed search page
        const searchUrl = 'https://www.indeed.com/jobs?q=software+engineer&l=Remote&start=0';
        console.log(`Fetching: ${searchUrl}`);

        const response = await fetch(searchUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5',
            }
        });

        if (!response.ok) {
            console.error(`HTTP ${response.status}: ${response.statusText}`);
            return;
        }

        const html = await response.text();
        const $ = cheerio.load(html);

        console.log('HTML loaded, searching for job cards...');

        // Try multiple selectors
        const selectors = [
            '.job_seen_beacon',
            '.resultContent',
            'div[data-jk]',
            '.jobCard',
            '.slider_item'
        ];

        for (const selector of selectors) {
            const count = $(selector).length;
            console.log(`Selector "${selector}": ${count} elements found`);
        }

        // Extract first few jobs as test
        const jobs: any[] = [];
        $('.job_seen_beacon, .resultContent, div[data-jk]').slice(0, 5).each((i, elem) => {
            const $elem = $(elem);
            const jobKey = $elem.attr('data-jk') || $elem.closest('[data-jk]').attr('data-jk');

            const title = $elem.find('h2.jobTitle span[title], .jobTitle span, h2 span').first().text().trim();
            const company = $elem.find('span[data-testid="company-name"], .companyName').first().text().trim();
            const location = $elem.find('div[data-testid="text-location"], .companyLocation').first().text().trim();

            if (title && company && jobKey) {
                jobs.push({
                    title,
                    company,
                    location: location || 'Not specified',
                    url: `https://www.indeed.com/viewjob?jk=${jobKey}`,
                    jobKey
                });
            }
        });

        console.log(`\nExtracted ${jobs.length} jobs:`);
        jobs.forEach((job, i) => {
            console.log(`\n${i + 1}. ${job.title}`);
            console.log(`   Company: ${job.company}`);
            console.log(`   Location: ${job.location}`);
            console.log(`   URL: ${job.url}`);
        });

        // Save to database
        if (jobs.length > 0) {
            console.log(`\nSaving jobs to database...`);
            for (const job of jobs) {
                await prisma.job.upsert({
                    where: {
                        source_externalId: {
                            source: 'indeed',
                            externalId: job.jobKey,
                        }
                    },
                    update: {
                        title: job.title,
                        company: job.company,
                        location: job.location,
                        url: job.url,
                    },
                    create: {
                        title: job.title,
                        company: job.company,
                        location: job.location,
                        description: `${job.title} position at ${job.company}. Apply on Indeed for full details.`,
                        url: job.url,
                        source: 'indeed',
                        externalId: job.jobKey,
                    },
                });
            }
            console.log(`Saved ${jobs.length} jobs to database!`);
        } else {
            console.log('No jobs extracted. HTML selectors may need adjustment.');
        }

    } catch (error) {
        console.error('Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testIndeedScraper();
