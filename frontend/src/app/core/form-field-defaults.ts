import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldDefaultOptions } from '@angular/material/form-field';

/**
 * Lets a hint or error that wraps grow its form field instead of spilling over the next one (the
 * default reserves a single line under the control). Add it to the `providers` of a component whose
 * template has form fields, such as a create / edit dialog or form page, or an auth form: a component, not the
 * root application config, because importing the token there drags Material's form field into the
 * initial bundle (+133 kB, over the 600 kB budget). A form that stacks its fields spaces them with its own
 * `gap`; a `.field-grid` does with its `row-gap`.
 */
export const DYNAMIC_SUBSCRIPT = {
  provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
  useValue: { subscriptSizing: 'dynamic' } satisfies MatFormFieldDefaultOptions,
};
