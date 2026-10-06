import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { CourseFeeClaim, ClaimAttachment } from '../models/course-fee-claim.model';

@Injectable({ providedIn: 'root' })
export class CourseFeeClaimService {
  // 复用现有会话与 HTTP 客户端，不从表单接收员工身份。
  // Reuse the current session and HTTP client without accepting an employee identity from the form.
  constructor(private readonly http: HttpClient) {}

  // 查询本人已有报销；被拒绝的记录也不能重复创建。
  // Read existing personal claims, including rejected claims that cannot be recreated.
  getMyClaims(): Observable<CourseFeeClaim[]> {
    return this.http.get<CourseFeeClaim[]>(environment.apiBaseUrl + '/course-fee-claims/me');
  }

  // JSON 与两份附件一次提交，multipart boundary 由浏览器设置。
  // Submit JSON and both attachments together, leaving the multipart boundary to the browser.
  submitClaim(applicationId: number, claimAmount: number, personallyPaid: boolean, receipt: File, certificate: File): Observable<CourseFeeClaim> {
    const body = new FormData();
    body.append('claim', new Blob([JSON.stringify({ applicationId, claimAmount, personallyPaid })], { type: 'application/json' }));
    body.append('receipt', receipt, receipt.name);
    body.append('certificate', certificate, certificate.name);
    return this.http.post<CourseFeeClaim>(environment.apiBaseUrl + '/course-fee-claims', body);
  }

  // 读取本人报销的已有附件，编辑时未替换的文件保持不变。
  // Read existing evidence so editing can retain files that are not replaced.
  getAttachments(claimId: number): Observable<ClaimAttachment[]> {
    return this.http.get<ClaimAttachment[]>(environment.apiBaseUrl + '/course-fee-claims/' + claimId + '/attachments');
  }

  // 将金额、版本及可选替换附件作为一次原子更新提交。
  // Submit the amount, version and optional replacement evidence as one atomic update.
  updateClaim(claimId: number, claimAmount: number, expectedVersion: number, receipt: File | null, certificate: File | null): Observable<CourseFeeClaim> {
    const body = new FormData();
    body.append('claim', new Blob([JSON.stringify({ claimAmount, expectedVersion })], { type: 'application/json' }));
    if (receipt) body.append('receipt', receipt, receipt.name);
    if (certificate) body.append('certificate', certificate, certificate.name);
    return this.http.put<CourseFeeClaim>(environment.apiBaseUrl + '/course-fee-claims/' + claimId, body);
  }

  // 使用显示版本撤回本人待审批报销，服务端保留历史。
  // Withdraw the owner's pending claim with its displayed version, retaining server-side history.
  withdrawClaim(claimId: number, expectedVersion: number): Observable<CourseFeeClaim> {
    return this.http.post<CourseFeeClaim>(environment.apiBaseUrl + '/course-fee-claims/' + claimId + '/withdraw', { expectedVersion });
  }
}
