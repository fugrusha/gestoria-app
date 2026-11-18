import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { errorStatus, ExchangeRates, type RateLookup } from './exchange-rates';

const settle = () => new Promise((resolve) => setTimeout(resolve));

const rate = (requested: string, observed: string, value = '1.0840'): RateLookup => ({
  currency: 'USD',
  requested_date: requested,
  rate_date: observed,
  rate: value,
  source: 'ecb',
});

describe('ExchangeRates', () => {
  let backend: HttpTestingController;
  let rates: ExchangeRates;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    rates = TestBed.inject(ExchangeRates);
  });

  afterEach(() => backend.verify());

  const lookupFor = (day: string) =>
    backend.expectOne((req) => req.url === '/api/v1/exchange-rates' && req.params.get('date') === day);

  describe('lookup', () => {
    it('asks for the currency and date as query parameters and holds the answer', async () => {
      const lookup = TestBed.runInInjectionContext(() => rates.lookup(() => 'USD', () => '2026-11-14'));
      TestBed.tick();

      const req = lookupFor('2026-11-14');
      expect(req.request.method).toBe('GET');
      expect(req.request.urlWithParams).toBe('/api/v1/exchange-rates?currency=USD&date=2026-11-14');
      req.flush(rate('2026-11-14', '2026-11-13'));
      await settle();

      expect(lookup.value()).toEqual(rate('2026-11-14', '2026-11-13'));
    });

    it('asks for nothing while the currency or the date is missing', () => {
      const currency = signal<string | undefined>(undefined);
      const lookup = TestBed.runInInjectionContext(() => rates.lookup(currency, () => '2026-11-14'));
      TestBed.tick();

      backend.expectNone(() => true);
      expect(lookup.status()).toBe('idle');
    });

    it('cancels a superseded lookup so only the latest date answers', async () => {
      const date = signal('2026-11-13');
      const lookup = TestBed.runInInjectionContext(() => rates.lookup(() => 'USD', date));
      TestBed.tick();
      const first = lookupFor('2026-11-13');

      date.set('2026-11-12');
      TestBed.tick();
      expect(first.cancelled).toBe(true);
      lookupFor('2026-11-12').flush(rate('2026-11-12', '2026-11-12', '1.0830'));
      await settle();

      expect(lookup.value()?.rate).toBe('1.0830');
    });

    it.each([404, 502])('surfaces a %i as an error with that status', async (status) => {
      const lookup = TestBed.runInInjectionContext(() => rates.lookup(() => 'USD', () => '2026-11-14'));
      TestBed.tick();

      lookupFor('2026-11-14').flush({ detail: 'nope' }, { status, statusText: 'Error' });
      await settle();

      expect(lookup.status()).toBe('error');
      expect(errorStatus(lookup.error())).toBe(status);
    });
  });

  describe('convert', () => {
    const convertFor = (amount: string, exchange: string) =>
      backend.expectOne(
        (req) =>
          req.url === '/api/v1/exchange-rates/convert' &&
          req.params.get('amount') === amount &&
          req.params.get('rate') === exchange,
      );

    it('sends the amount and rate as typed and holds the backend figure', async () => {
      const conversion = TestBed.runInInjectionContext(() => rates.convert(() => '1000.00', () => '1.0840'));
      TestBed.tick();

      const req = convertFor('1000.00', '1.0840');
      expect(req.request.urlWithParams).toBe('/api/v1/exchange-rates/convert?amount=1000.00&rate=1.0840');
      req.flush({ base_amount: '922.51' });
      await settle();

      expect(conversion.value()?.base_amount).toBe('922.51');
    });

    it('asks for nothing while the amount or the rate is missing', () => {
      const amount = signal<string | undefined>('1000.00');
      const exchange = signal<string | undefined>(undefined);
      const conversion = TestBed.runInInjectionContext(() => rates.convert(amount, exchange));
      TestBed.tick();

      backend.expectNone(() => true);
      expect(conversion.status()).toBe('idle');
    });

    it('cancels a superseded conversion so the latest input wins', async () => {
      const amount = signal<string | undefined>('1000.00');
      const conversion = TestBed.runInInjectionContext(() => rates.convert(amount, () => '1.0840'));
      TestBed.tick();
      const first = convertFor('1000.00', '1.0840');

      amount.set('2000.00');
      TestBed.tick();
      expect(first.cancelled).toBe(true);
      convertFor('2000.00', '1.0840').flush({ base_amount: '1845.02' });
      await settle();

      expect(conversion.value()?.base_amount).toBe('1845.02');
    });
  });

  describe('errorStatus', () => {
    it('is undefined for an error that is not an HTTP one', () => {
      expect(errorStatus(new Error('boom'))).toBeUndefined();
      expect(errorStatus(undefined)).toBeUndefined();
    });
  });
});
