import { describe, it, expect } from 'vitest'
import { accountPickerFilters, accountPickerTypeFilters } from './accountPickerFilters'

describe('accountPickerTypeFilters', () => {
  it('returns undefined when no types are given', () => {
    expect(accountPickerTypeFilters(undefined)).toBeUndefined()
  })

  it('returns undefined for an empty types array', () => {
    expect(accountPickerTypeFilters([])).toBeUndefined()
  })

  it('builds a single `type in [...]` filter clause for bank/cash', () => {
    expect(accountPickerTypeFilters(['bank', 'cash'])).toEqual([
      { field: 'type', op: 'in', value: ['bank', 'cash'] },
    ])
  })

  it('preserves a single-type restriction', () => {
    expect(accountPickerTypeFilters(['bank'])).toEqual([{ field: 'type', op: 'in', value: ['bank'] }])
  })
})

describe('accountPickerFilters', () => {
  it('returns undefined when neither restriction is given', () => {
    expect(accountPickerFilters(undefined, undefined)).toBeUndefined()
    expect(accountPickerFilters([], [])).toBeUndefined()
  })

  it('restricts by category code', () => {
    expect(accountPickerFilters(undefined, [4000, 8000])).toEqual([
      { field: 'category_code', op: 'in', value: [4000, 8000] },
    ])
  })

  it('ANDs a type and a category restriction', () => {
    expect(accountPickerFilters(['general'], [1000])).toEqual([
      { field: 'type', op: 'in', value: ['general'] },
      { field: 'category_code', op: 'in', value: [1000] },
    ])
  })
})
