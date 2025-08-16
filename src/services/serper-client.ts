import fetch from "node-fetch";
import {
  ISearchParams,
  ISearchResult,
  IScrapeParams,
  IScrapeResult,
} from "../types/serper.js";

/**
 * Interface for Serper API client to allow mocking in tests.
 */
export interface ISerperClient {
  /** Perform a web search using Serper API */
  search(params: ISearchParams): Promise<ISearchResult>;
  /** Scrape a URL using Serper API */
  scrape(params: IScrapeParams): Promise<IScrapeResult>;
}

/**
 * Implementation of Serper API client.
 */
export class SerperClient implements ISerperClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  /**
   * Initialize Serper API client.
   * @param apiKey - Serper API key for authentication
   * @param baseUrl - Base URL for Serper API (optional)
   */
  constructor(apiKey: string, baseUrl: string = "https://google.serper.dev") {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
  }

  /**
   * Builds a Google search query string with advanced operators
   * @param params - Search parameters including advanced operators
   * @returns Complete query string with operators
   * @private
   */
  private buildAdvancedQuery(params: ISearchParams): string {
    // Normalize and sanitize the query
    let query = params.q
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/"{2,}/g, '"')
      .replace(/'{2,}/g, "'")
      .replace(/[^\w\s\-"'@.:/]/g, '')
      .replace(/^["']|["']$/g, '')
      .trim();

    if (!query) {
      throw new Error('Query cannot be empty after sanitization');
    }

    // Add site restriction
    if (params.site) {
      const site = params.site.replace(/[^\w.-]/g, '');
      query += ` site:${site}`;
    }

    // Add file type filter
    if (params.filetype) {
      const filetype = params.filetype.replace(/[^\w]/g, '');
      query += ` filetype:${filetype}`;
    }

    // Add URL word search
    if (params.inurl) {
      const inurl = params.inurl.replace(/[^\w-]/g, '');
      query += ` inurl:${inurl}`;
    }

    // Add title word search
    if (params.intitle) {
      const intitle = params.intitle.replace(/[^\w\s-]/g, '');
      query += ` intitle:${intitle}`;
    }

    // Add related sites search
    if (params.related) {
      const related = params.related.replace(/[^\w.-]/g, '');
      query += ` related:${related}`;
    }

    // Add cached page view
    if (params.cache) {
      const cache = params.cache.replace(/[^\w.-:/]/g, '');
      query += ` cache:${cache}`;
    }

    // Add date range filters
    if (params.before) {
      const before = params.before.replace(/[^\d-]/g, '');
      query += ` before:${before}`;
    }
    if (params.after) {
      const after = params.after.replace(/[^\d-]/g, '');
      query += ` after:${after}`;
    }

    // Add exact phrase match
    if (params.exact) {
      const exact = params.exact.replace(/"/g, '');
      query += ` "${exact}"`;
    }

    // Add excluded terms
    if (params.exclude) {
      const excludeTerms = params.exclude
        .split(',')
        .map(term => term.trim().replace(/[^\w\s-]/g, ''))
        .filter(term => term.length > 0);
      query += excludeTerms.map(term => ` -${term}`).join('');
    }

    // Add OR terms
    if (params.or) {
      const orTerms = params.or
        .split(',')
        .map(term => term.trim().replace(/[^\w\s-]/g, ''))
        .filter(term => term.length > 0);
      if (orTerms.length > 0) {
        query += ` (${orTerms.join(' OR ')})`;
      }
    }

    return query.trim();
  }

  async search(params: ISearchParams): Promise<ISearchResult> {
    try {
      // Validate input parameters
      this.validateSearchParams(params);
      
      // Build the advanced query string
      const queryWithOperators = this.buildAdvancedQuery(params);

      // Create new params object with the enhanced query
      const enhancedParams = {
        ...params,
        q: queryWithOperators,
      };

      // Log query for debugging
      console.log(`Executing search query: ${queryWithOperators}`);

      const response = await fetch(`${this.baseUrl}/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey,
        },
        body: JSON.stringify(enhancedParams),
      });

      if (!response.ok) {
        const errorText = await response.text();
        
        // Provide more helpful error messages
        let userMessage = `Serper API error: ${response.status} ${response.statusText}`;
        
        if (response.status === 400) {
          userMessage += `. Query: "${queryWithOperators}". This might be due to malformed query syntax.`;
        } else if (response.status === 429) {
          userMessage += ". Rate limit exceeded. Please try again later.";
        } else if (response.status === 401) {
          userMessage += ". Invalid API key.";
        }
        
        throw new Error(`${userMessage} - ${errorText}`);
      }

      const data = (await response.json()) as ISearchResult;
      return data;
    } catch (error) {
      console.error("Serper search failed:", error);
      throw error;
    }
  }

  private validateSearchParams(params: ISearchParams): void {
    if (!params.q || typeof params.q !== 'string') {
      throw new Error('Query parameter "q" is required and must be a string');
    }
    
    if (params.q.trim().length === 0) {
      throw new Error('Query cannot be empty or just whitespace');
    }
    
    if (params.q.length > 500) {
      throw new Error('Query is too long (max 500 characters)');
    }
  }

  /**
   * Scrape a URL using Serper API.
   * @param params - Scrape parameters
   * @returns Promise resolving to scrape result
   * @throws Error if API request fails
   */
  async scrape(params: IScrapeParams): Promise<IScrapeResult> {
    if (!params.url) {
      throw new Error("URL is required for scraping");
    }
    try {
      const response = await fetch("https://scrape.serper.dev", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": this.apiKey,
        },
        body: JSON.stringify(params),
        redirect: "follow",
      });
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Serper API error: ${response.status} ${response.statusText} - ${errorText}`);
      }
      const result = (await response.json()) as IScrapeResult;
      return result;
    } catch (error) {
      console.error(error);
      throw error;
    }
  }
