import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class DiscoveryAgentService {
  private readonly logger = new Logger(DiscoveryAgentService.name);

  /**
   * Naive discovery: try common career URL patterns and return the first reachable one.
   */
  async findCareerPage(companyName: string): Promise<string | null> {
    const base = companyName.toLowerCase().replace(/\s+/g, '');
    const candidates = [
      `https://${base}.com/careers`,
      `https://www.${base}.com/careers`,
      `https://${base}.com/jobs`,
      `https://www.${base}.com/jobs`,
      `https://careers.${base}.com`,
      `https://jobs.${base}.com`,
    ];

    for (const url of candidates) {
      const ok = await this.isReachable(url);
      if (ok) {
        this.logger.log(`Discovered career page for ${companyName}: ${url}`);
        return url;
      }
    }
    return null;
  }

  private async isReachable(url: string): Promise<boolean> {
    try {
      const resp = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(5000),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }
}
