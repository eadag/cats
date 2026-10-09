import { TestBed } from '@angular/core/testing';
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
      return of({ claim: { claimNumber: 'CLM-' + String(1).padStart(6, '0'), claimId: 1, status: 'REIMBURSED' } as CourseFeeClaim, attachments: [] });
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
  return { courseId: 1, courseCode: 'CRS-' + String(1).padStart(6, '0'),
    key: id,
    application: { applicationNumber: 'APP-' + String(id).padStart(6, '0'), employeeNumber: 'EMP-' + String(1).padStart(6, '0'),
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
    batchSize: 20, enrolledCount: 3,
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
    item.claim = { claimNumber: 'CLM-' + String(1).padStart(6, '0'), claimId: 1, status: 'APPROVED' } as CourseFeeClaim;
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

// 通过渲染模板验证详情入口与付款入口分离，不调用真实接口。
// Verify separate details and payment controls in the rendered template without real API calls.
describe('Admin course-name details', function () {
  for (const claimsMode of [false, true]) {
    it('opens the selected record from the course name in ' + (claimsMode ? 'claims' : 'applications'), async function () {
      const api = { action: vi.fn() };
      TestBed.configureTestingModule({ imports: [AdminRecordsComponent], providers: [
        { provide: AdminManagementService, useValue: api },
        { provide: ClaimApprovalService, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { recordsKind: claimsMode ? 'claims' : 'applications' } } } }
      ] });
      const fixture = TestBed.createComponent(AdminRecordsComponent); const page = fixture.componentInstance;
      vi.spyOn(page, 'ngOnInit').mockImplementation(function () {});
      const open = vi.spyOn(page, 'open').mockResolvedValue();
      page.data.set({ employees: [], applications: [], claims: [], catalogue: { courses: [], batches: [], categories: [], domains: [], providers: [] }, holidays: [] } as unknown as NonNullable<ReturnType<typeof page.data>>);
      const item = row(1, claimsMode ? 'APPROVED' : 'APPLIED');
      page.rows.set([item]); fixture.detectChanges(); await fixture.whenStable();
      const table: HTMLTableElement = fixture.nativeElement.querySelector('table');
      const name = table.querySelector<HTMLButtonElement>('.course-details-link')!;
      expect(name.textContent).toContain('Java'); name.click();
      expect(open).toHaveBeenCalledWith(item);
      if (claimsMode) {
        table.querySelector<HTMLButtonElement>('.row-actions button')!.click();
        expect(open).toHaveBeenLastCalledWith(item, true);
      } else expect(table.querySelector('thead')!.textContent).not.toContain('Actions');
      expect(table.querySelector('tbody')!.textContent).not.toContain('View');
      expect(api.action).not.toHaveBeenCalled();
    });
  }
});

// 申请详情直接进入模态框，关闭后保留原列表位置且不提供业务写入操作。
// Open application details in a modal, retaining list position and keeping the record read-only.
describe('Admin application details dialog', function () {
  it('shows the selected application in a modal and dismisses with Escape without changing the page', async function () {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    const api = { action: vi.fn() }; const claimApi = { getEvidence: vi.fn() };
    TestBed.configureTestingModule({ imports: [AdminRecordsComponent], providers: [
      { provide: AdminManagementService, useValue: api },
      { provide: ClaimApprovalService, useValue: claimApi },
      { provide: ActivatedRoute, useValue: { snapshot: { data: { recordsKind: 'applications' } } } }
    ] });
    const fixture = TestBed.createComponent(AdminRecordsComponent); const page = fixture.componentInstance;
    vi.spyOn(page, 'ngOnInit').mockImplementation(function () {});
    page.data.set({ employees: [], applications: [], claims: [], catalogue: { courses: [], batches: [], categories: [], domains: [], providers: [] }, holidays: [] } as unknown as NonNullable<ReturnType<typeof page.data>>);
    const rows = []; for (let i = 1; i <= 6; i++) rows.push(row(i));
    page.rows.set(rows); page.page = 2; fixture.detectChanges();
    fixture.nativeElement.querySelector('.course-details-link').click(); fixture.detectChanges(); await fixture.whenStable();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog[open]');
    expect(dialog).not.toBeNull(); expect(dialog.getAttribute('aria-label')).toBe('Application Details');
    expect(dialog.textContent).toContain('APP-000006'); expect(dialog.textContent).toContain('Justification');
    expect(dialog.querySelector('form')).toBeNull();
    dialog.dispatchEvent(new Event('cancel', { cancelable: true })); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull(); expect(page.selected()).toBeNull();
    expect(page.page).toBe(2); expect(api.action).not.toHaveBeenCalled(); expect(claimApi.getEvidence).not.toHaveBeenCalled();
  });
});
