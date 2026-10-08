// 后端返回的个人报销记录，用于排除重复报销并显示提交结果。
// Personal claim responses used to exclude duplicates and display submission results.
export interface CourseFeeClaim {
  claimId: number;
  claimNumber: string;
  applicationId: number;
  applicationNumber: string;
  claimAmount: number;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'REIMBURSED' | 'WITHDRAWN';
  submittedAt: string;
  reviewedBy: number | null;
  reviewComment: string | null;
  reviewedAt: string | null;
  reimbursedAt: string | null;
  updatedAt: string;
  version: number;
}

// 编辑窗口只使用附件公开信息，不显示服务器存储路径。
// Use public attachment metadata in the editor without exposing server storage paths.
export interface ClaimAttachment {
  attachmentId: number;
  claimId: number;
  attachmentType: 'RECEIPT' | 'COMPLETION_CERTIFICATE';
  fileName: string;
  mimeType: string;
  uploadedAt: string;
}
