import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpHeaders
} from '@angular/common/http';
import { Observable, Subject, tap } from 'rxjs';
import {
  UserResponse,
  CreateUserRequest,
  CreateUserResponse,
  UpdateUserRequest,
  UserChangeEvent,
  User // Bổ sung import User để định nghĩa object phát đi
} from '../../models/user';

import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class UserService {
  // 1. Đài phát (Kín - Chỉ Service mới được phát sóng)
  private userUpdatedSubject = new Subject<UserChangeEvent>();

  // 2. Kênh phát (Mở - Để các Component khác đăng ký nghe)
  public userUpdated$ = this.userUpdatedSubject.asObservable();

  private readonly apiUrl =
    `${environment.reqresApiUrl}/users`;

  constructor(
    private http: HttpClient
  ) {}

  // HTTP HEADERS
  private getHeaders(): HttpHeaders {
    return new HttpHeaders({
      'x-api-key': environment.reqresApiKey
    });
  }

  // GET USERS
  getUsers(
    page: number = 1
  ): Observable<UserResponse> {
    return this.http.get<UserResponse>(
      `${this.apiUrl}?page=${page}`,
      {
        headers: this.getHeaders()
      }
    );
  }

  // CREATE USER
  createUser(
    user: CreateUserRequest
  ): Observable<CreateUserResponse> {
    return this.http.post<CreateUserResponse>(
      this.apiUrl,
      user,
      {
        headers: this.getHeaders()
      }
    ).pipe(
      // Chèn tap để phát tín hiệu ngay khi API trả về thành công
      tap((response) => {
        const createdUser: User = {
          id: Number(response.id),
          email: '',
          first_name: response.name,
          last_name: '',
          avatar: 'assets/default-avatar.png'
        };

        this.userUpdatedSubject.next({
          type: 'created',
          user: createdUser
        });
      })
    );
  }

  // UPDATE USER
  updateUser(
    id: number,
    user: UpdateUserRequest
  ): Observable<CreateUserResponse> {
    return this.http.put<CreateUserResponse>(
      `${this.apiUrl}/${id}`,
      user,
      {
        headers: this.getHeaders()
      }
    ).pipe(
      // Chèn tap để phát tín hiệu cập nhật
      tap((response) => {
        const nameParts = response.name ? response.name.trim().split(' ') : [];
        const firstName = nameParts.shift() ?? '';
        const lastName = nameParts.join(' ');

        const updatedUser: User = {
          id: id,
          email: '',
          first_name: firstName,
          last_name: lastName,
          avatar: 'assets/default-avatar.png'
        };

        this.userUpdatedSubject.next({
          type: 'updated',
          user: updatedUser
        });
      })
    );
  }

  // DELETE USER
  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/${id}`,
      {
        headers: this.getHeaders()
      }
    ).pipe(
      // Chèn tap để phát tín hiệu xóa
      tap(() => {
        const deletedUser: User = {
          id: id,
          email: '',
          first_name: '',
          last_name: '',
          avatar: ''
        };

        this.userUpdatedSubject.next({
          type: 'deleted',
          user: deletedUser
        });
      })
    );
  }

}