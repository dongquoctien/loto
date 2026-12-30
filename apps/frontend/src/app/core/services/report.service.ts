import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { PersonalReport, RoomReport, SettlementPayment } from '@loto/shared';
import { environment } from '../../../environments/environment';
import { catchError, of, Subscription, tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private personalReportSignal = signal<PersonalReport | null>(null);
  private roomReportSignal = signal<RoomReport | null>(null);
  private loadingSignal = signal(false);
  private errorSignal = signal<string | null>(null);

  readonly personalReport = this.personalReportSignal.asReadonly();
  readonly roomReport = this.roomReportSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  private personalRequest?: Subscription;
  private roomRequest?: Subscription;

  constructor(private http: HttpClient) {}

  loadPersonalReport(roomCode: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);

    this.personalRequest?.unsubscribe();
    this.personalRequest = this.http
      .get<PersonalReport>(`${environment.apiUrl}/rooms/${roomCode}/report/personal`)
      .pipe(
        tap((report) => {
          this.personalReportSignal.set(report);
          this.loadingSignal.set(false);
        }),
        catchError((err) => {
          this.errorSignal.set(err.error?.message || 'Không thể tải báo cáo cá nhân');
          this.loadingSignal.set(false);
          return of(null);
        })
      )
      .subscribe();
  }

  loadRoomReport(roomCode: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);

    this.roomRequest?.unsubscribe();
    this.roomRequest = this.http
      .get<RoomReport>(`${environment.apiUrl}/rooms/${roomCode}/report/room`)
      .pipe(
        tap((report) => {
          this.roomReportSignal.set(report);
          this.loadingSignal.set(false);
        }),
        catchError((err) => {
          this.errorSignal.set(err.error?.message || 'Không thể tải báo cáo phòng');
          this.loadingSignal.set(false);
          return of(null);
        })
      )
      .subscribe();
  }

  loadAllReports(roomCode: string): void {
    // Never show the previous room's money while the new figures load
    this.clearReports();
    this.loadPersonalReport(roomCode);
    this.loadRoomReport(roomCode);
  }

  /** New figures without blanking the ones on screen. */
  refresh(roomCode: string): void {
    const url = `${environment.apiUrl}/rooms/${roomCode}/report`;
    this.personalRequest?.unsubscribe();
    this.personalRequest = this.http.get<PersonalReport>(`${url}/personal`).subscribe({
      next: (report) => {
        this.personalReportSignal.set(report);
        this.loadingSignal.set(false);
      },
      error: () => this.loadingSignal.set(false),
    });
    this.roomRequest?.unsubscribe();
    this.roomRequest = this.http.get<RoomReport>(`${url}/room`).subscribe({
      next: (report) => this.roomReportSignal.set(report),
      error: () => undefined,
    });
  }

  reportPayment(roomCode: string, toUserId: number) {
    return this.http.post<SettlementPayment>(`${environment.apiUrl}/rooms/${roomCode}/payments`, { toUserId });
  }

  answerPayment(roomCode: string, id: number, answer: 'confirm' | 'reject' | 'cancel') {
    return this.http.post<SettlementPayment>(`${environment.apiUrl}/rooms/${roomCode}/payments/${id}/${answer}`, {});
  }

  clearReports(): void {
    this.personalReportSignal.set(null);
    this.roomReportSignal.set(null);
    this.errorSignal.set(null);
  }
}
