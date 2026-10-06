import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { AdminRecordsComponent, AdminRecordRow } from './admin-records.component';
import { AdminManagementService } from '../../../services/admin-management.service';
import { ClaimApprovalService } from '../../../services/claim-approval.service';
import type { CourseFeeClaim } from '../../../models/course-fee-claim.model';
// 付款边界采用模拟接口，不向真实数据库登记付款。
// Payment boundary tests mock the API and never record a live reimbursement.
function component(claims = false) {
  const api = {
    action: vi.fn(function () {
      return of({});
    }),
  };
  const claimApi = {
    getEvidence: vi.fn(function () {
      return of({ claim: { claimId: 1, status: 'REIMBURSED' } as CourseFeeClaim, attachments: [] });
    }),
  };
  const page = new AdminRecordsComponent(
    api as unknown as AdminManagementService,
    claimApi as unknown as ClaimApprovalService,
    {
      snapshot: { data: { recordsKind: claims ? 'claims' : 'applications' } },
    } as unknown as ActivatedRoute,
  );
  return { page, api, claimApi };
}
function row(id: number, status = 'APPLIED'): AdminRecordRow {
  return {
    key: id,
    application: {
      applicationId: id,
      employeeId: 1,
      batchId: 1,
      applicationStatus: status,
      submittedAt: '2026-10-01',
      justification: 'Test',
    } as AdminRecordRow['application'],
    claim: null,
    employeeName: 'Alex',
    courseName: 'Java',
    category: 'INTERNAL',
    start: '2026-10-02',
    end: '2026-10-07',
    days: 4,
    fee: 100,
    status,
    reviewer: 'Manager',
  };
}
describe('Admin record boundaries', function () {
  it('filters overlapping training dates and uses five rows per page', function () {
    const { page } = component();
    const rows = [];
    for (let i = 1; i <= 11; i++) rows.push(row(i));
    page.rows.set(rows);
    page.from = '2026-10-05';
    page.to = '2026-10-06';
    expect(page.filtered.length).toBe(11);
    expect(page.visible.length).toBe(5);
    page.page = 3;
    expect(page.visible[0].key).toBe(11);
    page.to = '2026-10-04';
    expect(page.filtered).toEqual([]);
  });
  it('does not offer payment when the freshly read claim has already been reimbursed', async function () {
    const { page, api, claimApi } = component(true);
    const item = row(1, 'APPROVED');
    item.claim = { claimId: 1, status: 'APPROVED' } as CourseFeeClaim;
    await page.open(item, true);
    expect(claimApi.getEvidence).toHaveBeenCalledWith(1);
    expect(page.paying()).toBe(false);
    await page.reimburse();
    expect(api.action).not.toHaveBeenCalled();
  });
  it('keeps application details read-only without fetching claim evidence', async function () {
    const { page, api, claimApi } = component();
    await page.open(row(1));
    expect(page.selected()?.key).toBe(1);
    expect(api.action).not.toHaveBeenCalled();
    expect(claimApi.getEvidence).not.toHaveBeenCalled();
  });
});
