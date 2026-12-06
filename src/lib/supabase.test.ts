import { describe, expect, it } from 'vitest';
import { normalizeUrl } from './supabase';

describe('normalizeUrl', () => {
  it('vangt plakfouten op', () => {
    expect(normalizeUrl('https://abcd1234.supabase.co')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl(' https://abcd1234.supabase.co/ \n')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl('"https://abcd1234.supabase.co"')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl('abcd1234.supabase.co')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl('https://abcd1234.supabase.co/rest/v1/')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl('https://supabase.com/dashboard/project/abcd1234/settings/api')).toBe('https://abcd1234.supabase.co');
    expect(normalizeUrl(undefined)).toBe('');
  });
});
