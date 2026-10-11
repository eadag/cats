import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { IconComponent } from '../icon/icon.component';

// 所有业务日历共用日期弹窗；内容与分页由各页面提供。
// Share one day dialog across business calendars; each page supplies its content and pagination.
@Component({
  selector: 'app-calendar-day-dialog', standalone: true,
  imports: [DatePipe, IconComponent],
  templateUrl: './calendar-day-dialog.component.html',
  styleUrl: './calendar-day-dialog.component.scss'
})
export class CalendarDayDialogComponent implements AfterViewInit, OnDestroy {
  @Input({required: true}) date = '';
  @Output() dismiss = new EventEmitter<void>();
  @ViewChild('dialog', {static: true}) private dialog!: ElementRef<HTMLDialogElement>;
  private opener: HTMLElement | null = null;

  // 使用浏览器模态层阻止背景操作，并记录关闭后的焦点位置。
  // Use the browser modal layer to block background interaction and remember the return focus.
  ngAfterViewInit(): void {
    this.opener = this.dialog.nativeElement.ownerDocument.activeElement as HTMLElement | null;
    this.dialog.nativeElement.showModal();
  }

  // Escape 与关闭按钮使用同一流程，清理父页面选中的日期。
  // Handle Escape like Close so the parent also clears its selected date.
  cancel(event: Event): void {
    event.preventDefault();
    this.dismiss.emit();
  }

  // 离开页面或关闭时释放弹窗，将焦点还给仍存在的触发按钮。
  // Release the modal on close or navigation and restore focus to the surviving trigger.
  ngOnDestroy(): void {
    this.dialog.nativeElement.close();
    if (this.opener?.isConnected) this.opener.focus();
  }
}
