import type { ReferenceConfig, ReferenceKind } from '../../../models/admin-management.model';
// 字段配置只定义表单和展示，不代替后端业务验证。
// Field configuration controls forms and display without replacing backend business validation.
export const REFERENCE_CONFIG: Record<ReferenceKind, ReferenceConfig> = {
  designations: {
    title: 'Designations',
    singular: 'Designation',
    description: 'Default training days and budget given to each designation',
    path: '/designations',
    id: 'designationId',
    status: false,
    fields: [
      { key: 'designationName', label: 'Designation', type: 'text' },
      {
        key: 'annualEntitledDays',
        label: 'Default days',
        type: 'number',
        min: 0,
        max: 99999999.99,
        step: '0.01',
      },
      {
        key: 'annualEntitledBudget',
        label: 'Default budget (SGD)',
        type: 'number',
        min: 0,
        max: 99999999.99,
        step: '0.01',
      },
    ],
  },
  providers: {
    title: 'Training Providers',
    singular: 'Provider',
    description: 'Organisations that deliver courses in the catalogue',
    path: '/training-providers',
    id: 'providerId',
    status: true,
    fields: [
      { key: 'providerName', label: 'Provider', type: 'text' },
      { key: 'contactEmail', label: 'Email', type: 'email' },
      { key: 'contactPhone', label: 'Phone', type: 'text' },
      { key: 'website', label: 'Website', type: 'text' },
    ],
  },
  domains: {
    title: 'Categories & Domains',
    singular: 'Domain',
    description: 'How courses are grouped and what rules apply to each group',
    path: '/course-domains',
    id: 'domainId',
    status: true,
    fields: [
      { key: 'domainCode', label: 'Domain code', type: 'text' },
      {
        key: 'domainName',
        label: 'Domain',
        type: 'select',
        options: ['TECHNOLOGY', 'SCIENCE', 'MANAGEMENT', 'LEADERSHIP', 'SKILL'],
      },
    ],
  },
  holidays: {
    title: 'Public Holidays',
    singular: 'Holiday',
    description: 'Non-working dates excluded from training-day calculations',
    path: '/public-holidays',
    id: 'holidayId',
    status: false,
    fields: [
      { key: 'holidayName', label: 'Holiday', type: 'text' },
      { key: 'holidayStartDate', label: 'Start date', type: 'date' },
      {
        key: 'holidayDuration',
        label: 'Calendar days',
        type: 'number',
        min: 1,
        max: 366,
        step: '1',
      },
    ],
  },
};
