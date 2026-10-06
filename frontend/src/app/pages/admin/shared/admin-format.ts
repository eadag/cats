import { HttpErrorResponse } from '@angular/common/http';
// 固定枚举的英文显示名称，与服务器值保持分离。
// Keep English display labels separate from server enum values.
export function displayName(value: unknown): string {
  const text = String(value ?? '—');
  const names: Record<string, string> = {
    INTERNAL: 'Internal Training',
    EXTERNAL: 'External Course',
    PROFESSIONALCERTIFICATION: 'Professional Certification',
    DELETED: 'Withdrawn',
    APPROVED: 'Approved',
    REIMBURSED: 'Reimbursed',
  };
  if (names[text]) return names[text];
  if (/^[A-Z_]+$/.test(text))
    return text
      .toLowerCase()
      .replaceAll('_', ' ')
      .replace(/\b\w/g, function (letter) {
        return letter.toUpperCase();
      });
  return text;
}
// 用 UTC 日期运算避免浏览器时区或夏令时改变课程日期。
// Use UTC date arithmetic so browser time zones and daylight saving cannot shift course dates.
export function endDate(start: string, duration: number): string {
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + Math.max(1, Math.ceil(duration)) - 1);
  return date.toISOString().slice(0, 10);
}
// 显示服务端验证信息，不把错误当作空列表。
// Display server validation errors rather than treating failures as empty results.
export function adminError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) return 'Your session has expired. Please sign in again.';
    if (error.status === 0) return 'Cannot connect to the server. Please try again.';
    if (typeof error.error?.message === 'string') return error.error.message;
  }
  return 'The request could not be completed. Please refresh and try again.';
}
// CSV 导出转义引号并屏蔽公式开头，防止表格软件执行数据内容。
// Escape CSV quotes and neutralize formula prefixes so spreadsheet apps do not execute cell content.
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
// 仅生成本地下载，不上传或发送数据到外部服务。
// Create a local download without uploading data to external services.
export function downloadFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(function () {
    URL.revokeObjectURL(url);
  }, 1000);
}
