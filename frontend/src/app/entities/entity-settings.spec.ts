import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { EntitySettings } from './entity-settings';

const alpha: LegalEntity = {
  id: 'a',
  name: 'Alpha SL',
  nif: 'B12345678',
  owner_id: 'u',
  cnae_code: '6201',
  iae_epigrafe: '834',
  address: 'Calle Mayor 1\n28013 Madrid',
  email: 'factura@alpha.example',
  phone: '600 000 000',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};
const beta: LegalEntity = {
  id: 'b',
  name: 'Beta',
  nif: 'X7654321L',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

function control(root: HTMLElement, label: string): HTMLInputElement | HTMLTextAreaElement {
  const field = [...root.querySelectorAll('mat-form-field')].find((f) => f.querySelector('mat-label')?.textContent?.includes(label));
  return field!.querySelector('input, textarea')!;
}

function type(root: HTMLElement, label: string, value: string): void {
  const element = control(root, label);
  element.value = value;
  element.dispatchEvent(new Event('input'));
}

function submitForm(root: HTMLElement): void {
  root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
}

describe('EntitySettings', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<EntitySettings>;
  let root: HTMLElement;

  /** Loads the user's entities the way the gate does, then opens the page on the selected one. */
  async function open(entities: LegalEntity[] = [alpha]): Promise<void> {
    const context = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush(entities);
    await settle();
    fixture = TestBed.createComponent(EntitySettings);
    root = fixture.nativeElement;
    await fixture.whenStable();
    expect(context.state()).toBe('ready');
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
  });

  afterEach(() => backend.verify());

  /** Submits, answers the PATCH with `reply` (or the request merged into alpha) and returns what was sent. */
  async function save(reply?: LegalEntity, id = 'a'): Promise<Record<string, unknown>> {
    submitForm(root);
    await settle();
    const req = backend.expectOne({ method: 'PATCH', url: `/api/v1/entities/${id}` });
    req.flush(reply ?? { ...alpha, ...req.request.body });
    await settle();
    await fixture.whenStable();
    return req.request.body;
  }

  describe('Identity and invoice details can be edited', () => {
    it('is prefilled from the selected entity, with empty optional fields blank', async () => {
      await open([alpha, beta]);

      expect(control(root, 'Name').value).toBe('Alpha SL');
      expect(control(root, 'NIF').value).toBe('B12345678');
      expect(control(root, 'CNAE').value).toBe('6201');
      expect(control(root, 'IAE').value).toBe('834');
      expect(control(root, 'Address').value).toBe('Calle Mayor 1\n28013 Madrid');
      expect(control(root, 'Email').value).toBe('factura@alpha.example');
      expect(control(root, 'Phone').value).toBe('600 000 000');
    });

    it('shows blank fields for an entity with no optional details', async () => {
      await open([alpha, beta]);
      TestBed.inject(EntityContext).select('b');
      await fixture.whenStable();

      expect(control(root, 'Name').value).toBe('Beta');
      for (const label of ['CNAE', 'IAE', 'Address', 'Email', 'Phone']) {
        expect(control(root, label).value, label).toBe('');
      }
    });

    it('sends the new NIF and address, confirms the save and updates the entity everywhere', async () => {
      await open();
      type(root, 'NIF', ' B87654321 ');
      type(root, 'Address', 'Gran Vía 5\n28013 Madrid');

      const body = await save();

      expect(body).toEqual({
        name: 'Alpha SL',
        nif: 'B87654321',
        cnae_code: '6201',
        iae_epigrafe: '834',
        activity_code: null,
        activity_type: null,
        address: 'Gran Vía 5\n28013 Madrid',
        email: 'factura@alpha.example',
        phone: '600 000 000',
      });
      expect(root.querySelector('[role=status]')?.textContent).toContain('Changes saved');
      expect(TestBed.inject(EntityContext).selected()?.nif).toBe('B87654321');
      expect(control(root, 'NIF').value).toBe('B87654321');
    });

    it('sends an emptied optional field as null so it is cleared', async () => {
      await open();
      type(root, 'Phone', '   ');

      const body = await save();

      expect(body['phone']).toBeNull();
      expect(body['email']).toBe('factura@alpha.example');
      expect(TestBed.inject(EntityContext).selected()?.phone).toBeNull();
      expect(control(root, 'Phone').value).toBe('');
    });

    it('keeps the lines of an address typed on three lines', async () => {
      await open();
      type(root, 'Address', 'Calle Mayor 1\nEdificio B, 2º\n28013 Madrid');

      const body = await save();

      expect(body['address']).toBe('Calle Mayor 1\nEdificio B, 2º\n28013 Madrid');
      expect(control(root, 'Address').value).toBe('Calle Mayor 1\nEdificio B, 2º\n28013 Madrid');
      expect(TestBed.inject(EntityContext).selected()?.address).toBe('Calle Mayor 1\nEdificio B, 2º\n28013 Madrid');
    });

    it('requires a name and a NIF and sends nothing otherwise', async () => {
      await open();
      type(root, 'Name', '');
      type(root, 'NIF', '  '); // spaces only: trimmed to nothing, so as good as empty
      submitForm(root);
      await settle();
      await fixture.whenStable();

      expect(root.textContent).toContain('Name is required');
      expect(root.textContent).toContain('NIF is required');
      backend.expectNone({ method: 'PATCH', url: '/api/v1/entities/a' });
      expect(root.querySelector('[role=status]')?.textContent).toBe('');
    });

    it('stays open with the input intact and shows the rejection when the backend refuses the values', async () => {
      await open();
      type(root, 'NIF', 'bad');
      submitForm(root);
      await settle();

      backend
        .expectOne({ method: 'PATCH', url: '/api/v1/entities/a' })
        .flush({ detail: [{ loc: ['body', 'nif'], msg: 'Invalid NIF' }] }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('nif: Invalid NIF');
      expect(control(root, 'NIF').value).toBe('bad');
      expect(root.querySelector('[role=status]')?.textContent).toBe('');
      expect(TestBed.inject(EntityContext).selected()?.nif).toBe('B12345678');
    });

    it('drops an earlier confirmation when the next save fails', async () => {
      await open();
      await save();
      expect(root.querySelector('[role=status]')?.textContent).toContain('Changes saved');

      submitForm(root);
      await settle();
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a' }).flush({ detail: 'nope' }, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=status]')?.textContent).toBe('');
      expect(root.querySelector('[role=alert]')?.textContent).toContain('nope');
    });

    it("shows the newly selected entity's values and none of the previous entity's when the selection changes", async () => {
      await open([alpha, beta]);

      TestBed.inject(EntityContext).select('b');
      await settle();
      await fixture.whenStable();

      expect(control(root, 'Name').value).toBe('Beta');
      expect(control(root, 'NIF').value).toBe('X7654321L');
      expect(control(root, 'Address').value).toBe('');
      expect(root.textContent).not.toContain('Alpha');
    });

    it('saves the entity that was selected, not the first one', async () => {
      await open([alpha, beta]);
      TestBed.inject(EntityContext).select('b');
      await settle();
      type(root, 'Phone', '911 111 111');

      const body = await save({ ...beta, phone: '911 111 111' }, 'b');

      expect(body['phone']).toBe('911 111 111');
      expect(TestBed.inject(EntityContext).entities()[0]).toEqual(alpha);
    });
  });

  describe('Bank details are not part of the entity', () => {
    it('has no IBAN control and does not send an iban when saving', async () => {
      await open();

      const labels = [...root.querySelectorAll('mat-label')].map((label) => label.textContent?.trim());
      expect(labels).toEqual([
        'Name',
        'NIF',
        'CNAE code (optional)',
        'IAE epígrafe (optional)',
        'Activity code (optional)',
        'Activity type (optional)',
        'Address (optional)',
        'Email (optional)',
        'Phone (optional)',
      ]);
      expect(root.textContent).not.toContain('IBAN');

      const body = await save();

      expect(Object.keys(body)).not.toContain('iban');
    });
  });

  describe('The IVA and IRPF regimes are not offered', () => {
    it('shows no regime field and does not send either regime when saving', async () => {
      await open();

      expect(root.textContent).not.toMatch(/regime|régimen/i);
      expect(root.textContent).not.toContain('IVA');
      expect(root.textContent).not.toContain('IRPF');

      const body = await save();

      expect(Object.keys(body)).not.toContain('iva_regime');
      expect(Object.keys(body)).not.toContain('irpf_regime');
    });
  });

  describe('Activity details can be edited', () => {
    const withActivity: LegalEntity = { ...alpha, activity_code: 'A', activity_type: '05' };

    it('is prefilled with the stored activity details, blank when there are none', async () => {
      await open([withActivity, beta]);

      expect(control(root, 'Activity code').value).toBe('A');
      expect(control(root, 'Activity type').value).toBe('05');

      TestBed.inject(EntityContext).select('b');
      await fixture.whenStable();

      expect(control(root, 'Activity code').value).toBe('');
      expect(control(root, 'Activity type').value).toBe('');
    });

    it('sends both values, confirms the save and shows them again', async () => {
      await open();
      type(root, 'Activity code', ' A ');
      type(root, 'Activity type', '05');

      const body = await save();

      expect(body['activity_code']).toBe('A');
      expect(body['activity_type']).toBe('05');
      expect(root.querySelector('[role=status]')?.textContent).toContain('Changes saved');
      expect(TestBed.inject(EntityContext).selected()?.activity_type).toBe('05');
      expect(control(root, 'Activity code').value).toBe('A');
    });

    it('sends an emptied activity field as null so it is cleared', async () => {
      await open([withActivity]);
      type(root, 'Activity type', '   ');

      const body = await save();

      expect(body['activity_type']).toBeNull();
      expect(body['activity_code']).toBe('A');
      expect(TestBed.inject(EntityContext).selected()?.activity_type).toBeNull();
      expect(control(root, 'Activity type').value).toBe('');
    });

    it('does not block the save when both are empty', async () => {
      await open();

      const body = await save();

      expect(body['activity_code']).toBeNull();
      expect(body['activity_type']).toBeNull();
      expect(root.querySelector('.mat-mdc-form-field-error')).toBeNull();
      expect(root.querySelector('[role=status]')?.textContent).toContain('Changes saved');
    });

    it('keeps the form open with the input when the backend rejects a value', async () => {
      await open();
      type(root, 'Activity code', '123456');
      submitForm(root);
      await settle();

      backend
        .expectOne({ method: 'PATCH', url: '/api/v1/entities/a' })
        .flush({ detail: [{ loc: ['body', 'activity_code'], msg: 'String should have at most 5 characters' }] }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('activity_code: String should have at most 5 characters');
      expect(control(root, 'Activity code').value).toBe('123456');
      expect(TestBed.inject(EntityContext).selected()?.activity_code ?? null).toBeNull();
    });

    it('shows the hints under the fields', async () => {
      await open();

      const hints = [...root.querySelectorAll('mat-hint')].map((hint) => hint.textContent?.trim());
      expect(hints).toContain('AEAT libro registro, e.g. A');
      expect(hints).toContain('AEAT libro registro, e.g. 05');
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('reads its labels, buttons and confirmation in Spanish, keeping the fiscal terms', async () => {
      await open();

      const labels = [...root.querySelectorAll('mat-label')].map((label) => label.textContent?.trim());
      expect(labels).toEqual([
        'Nombre o razón social',
        'NIF',
        'Código CNAE (opcional)',
        'Epígrafe del IAE (opcional)',
        'Código de actividad (opcional)',
        'Tipo de actividad (opcional)',
        'Dirección (opcional)',
        'Correo electrónico (opcional)',
        'Teléfono (opcional)',
      ]);
      expect(root.textContent).not.toContain('IBAN');
      expect(root.querySelector('h1')?.textContent).toBe('Ajustes de la entidad');
      expect(root.textContent).toContain('Datos para las facturas');
      expect(root.querySelector('button[type=submit]')?.textContent).toBe('Guardar');
      expect(root.querySelector('.danger-zone h2')?.textContent).toBe('Eliminar la entidad');
      expect(root.querySelector('.danger-zone button')?.textContent).toBe('Eliminar entidad');

      await save();
      expect(root.querySelector('[role=status]')?.textContent).toContain('Cambios guardados.');
    });

    it('words the activity fields and their hints in Spanish', async () => {
      await open();

      expect(control(root, 'Código de actividad').value).toBe('');
      expect(control(root, 'Tipo de actividad').value).toBe('');
      const hints = [...root.querySelectorAll('mat-hint')].map((hint) => hint.textContent?.trim());
      expect(hints).toContain('Libro registro AEAT, p. ej. A');
      expect(hints).toContain('Libro registro AEAT, p. ej. 05');
    });

    it('words the required-field messages in Spanish', async () => {
      await open();
      type(root, 'Nombre', '');
      type(root, 'NIF', '');
      submitForm(root);
      await settle();
      await fixture.whenStable();

      expect(root.textContent).toContain('Escribe el nombre o la razón social');
      expect(root.textContent).toContain('Escribe el NIF');
      backend.expectNone({ method: 'PATCH', url: '/api/v1/entities/a' });
    });
  });
});
