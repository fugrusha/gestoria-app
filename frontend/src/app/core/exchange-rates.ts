import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from './api';

/** The ECB euro reference rate of a currency on a date, or of the latest earlier day that has one. */
export type RateLookup = components['schemas']['RateLookup'];
/** The euro figure of an amount at a rate, worked out by the backend. */
export type EuroConversion = components['schemas']['EuroConversion'];

/**
 * The HTTP status of a failed lookup or conversion, so the form can tell "no rate for that date" (404) from "the
 * ECB could not be reached" (502), or `undefined` when the error is not an HTTP one.
 */
export function errorStatus(error: unknown): number | undefined {
  return error instanceof HttpErrorResponse ? error.status : undefined;
}

/**
 * Exchange rates from the backend. The rate is public data (any signed-in user may ask) and the euro conversion is
 * the backend's own arithmetic, so the browser never divides money; both are resources keyed on signals, which
 * cancels a superseded request and so makes the answer of the latest input the one that counts.
 */
@Service()
export class ExchangeRates {
  private readonly http = inject(HttpClient);
  /**
   * The rate of `currency` on `date` (ISO). Idle while either is undefined. A date with no rate of its own answers
   * the latest earlier one, with the date it really comes from. Call from an injection context.
   */
  lookup(currency: () => string | undefined, date: () => string | undefined) {
    return httpResource<RateLookup>(() => {
      const code = currency();
      const day = date();
      return code === undefined || day === undefined
        ? undefined
        : { url: `${API_BASE}/exchange-rates`, params: { currency: code, date: day } };
    });
  }

  /**
   * The euro amount of `amount` at `rate`, both dot-decimal strings. Idle while either is undefined, which is how a
   * form with a missing or invalid input asks for nothing. Call from an injection context.
   */
  convert(amount: () => string | undefined, rate: () => string | undefined) {
    return httpResource<EuroConversion>(() => {
      const value = amount();
      const exchange = rate();
      return value === undefined || exchange === undefined
        ? undefined
        : { url: `${API_BASE}/exchange-rates/convert`, params: { amount: value, rate: exchange } };
    });
  }

  /** A conversion carrying its exact primitive input key, for cost validation that must reject stale values. */
  preview(key: () => string | undefined) {
    return rxResource({
      params: key,
      stream: ({ params }) => {
        const [amount, rate] = params.split('|');
        return this.http.get<EuroConversion>(`${API_BASE}/exchange-rates/convert`, { params: { amount, rate } }).pipe(
          map((value) => ({ ...value, inputKey: params })),
        );
      },
    });
  }
}
