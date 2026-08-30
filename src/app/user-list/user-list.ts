import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UserService } from '../services/user';
import { Component, OnInit, OnDestroy } from '@angular/core'; 
import { BehaviorSubject, Subject, EMPTY, debounceTime, distinctUntilChanged, map, switchMap, concatMap, catchError, tap, combineLatest, takeUntil } from 'rxjs'; 
import {
  User,
  CreateUserRequest
} from '../../models/user';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './user-list.html',
  styleUrls: ['./user-list.scss']
})
export class UserList implements OnInit , OnDestroy {
  
  private destroy$ = new Subject<void>();

  // ==========================================
  // CORE STATE & EVENTS
  // ==========================================
  private usersSubject = new BehaviorSubject<User[]>([]);
  public users$ = this.usersSubject.asObservable();

  // ĐÃ TRẢ VỀ BehaviorSubject: Từ khóa tìm kiếm là một State cần giữ giá trị hiện tại
  private searchSubject = new BehaviorSubject<string>('');
  private pageSubject = new Subject<number>();
  private createUserQueueSubject = new Subject<CreateUserRequest>();
  
  searchKeyword = '';
  
  // REACTIVE DERIVED STATE CHO UI
  filteredUsers$!: import('rxjs').Observable<User[]>;

  // TÁCH BẠCH LOADING STATE CHO TỪNG NGHIỆP VỤ (CHUẨN UX PRODUCTION)
  isLoadingUsers = false;
  isDeletingUser = false;
  errorMessage = '';
  
  currentPage = 1;
  totalPages = 1;

  isAddUserModalOpen = false;
  isCreatingUser = false;
  createUserError = '';
  addUserForm = { name: '', job: '' };

  isEditUserModalOpen = false;
  isUpdatingUser = false;
  updateUserError = '';
  selectedUser: User | null = null;
  editUserForm = { name: '', job: '' };

  constructor(
    private userService: UserService
  ) {}
  
  ngOnInit(): void {

    // 1. LẮNG NGHE CHUYỂN TRANG (PAGINATION)
    this.pageSubject.pipe(
      tap(() => {
        this.isLoadingUsers = true;
        this.errorMessage = '';
      }),
      switchMap(page => 
        this.userService.getUsers(page).pipe(
          tap(() => console.log(`[Pagination] API trả dữ liệu trang ${page}`)),
          map(response => ({
            users: response.data,
            page: response.page,
            totalPages: response.total_pages
          })),
          catchError(error => {
            console.error('[Pagination]', error);
            this.errorMessage = 'Không thể tải danh sách người dùng. Vui lòng thử lại.';
            this.isLoadingUsers = false;
            return EMPTY;
          })
        )
      ),
      takeUntil(this.destroy$)
    ).subscribe(result => {
      this.usersSubject.next(result.users); 
      this.currentPage = result.page;
      this.totalPages = result.totalPages;
      this.isLoadingUsers = false;
    });

    this.loadUsers();

    // 2. LẮNG NGHE TRẠM PHÁT THANH CRUD (EVENT BUS)
    this.userService.userUpdated$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (event) => {
          console.log('[Trạm phát thanh] Phát hiện User thay đổi:', event);
          const currentUsers = this.usersSubject.value; 

          if (event.type === 'created') {
            this.usersSubject.next([event.user, ...currentUsers]);
          } 
          else if (event.type === 'updated') {
            const updatedList = currentUsers.map(u => u.id === event.user.id ? event.user : u);
            this.usersSubject.next(updatedList);
          } 
          else if (event.type === 'deleted') {
            const filteredList = currentUsers.filter(u => u.id !== event.user.id);
            this.usersSubject.next(filteredList);
          }
        }
      });

    // 3. COMBINE LATEST: KẾT HỢP USERS STATE VÀ SEARCH STATE
    const search$ = this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      map(keyword => keyword.trim().toLowerCase())
    );

    this.filteredUsers$ = combineLatest([
      this.users$,
      search$
    ]).pipe(
      map(([users, keyword]) => {
        if (!keyword || keyword.length < 2) {
          return users;
        }

        return users.filter(user =>
          user.first_name.toLowerCase().includes(keyword) ||
          user.last_name.toLowerCase().includes(keyword) ||
          user.email.toLowerCase().includes(keyword)
        );
      })
    );

    // 4. LẮNG NGHE HÀNG ĐỢI TẠO USER (IMPORT QUEUE)
    this.createUserQueueSubject.pipe(
      concatMap(userReq => {
        console.log(`[Import Queue] Bắt đầu gọi API tạo: ${userReq.name}...`);
        
        return this.userService.createUser(userReq).pipe(
          tap(response => {
            console.log(`[Import Queue] Đã tạo: ${response.name}`);
          }),
          catchError(error => {
            console.error(`[Import Queue] Lỗi: ${userReq.name}`, error);
            return EMPTY;
          })
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe();
  }

  onKeywordChange(keyword: string): void {
    this.searchSubject.next(keyword);
  }

  loadUsers(): void {
    this.pageSubject.next(this.currentPage);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.loadUsers();
  }

  trackByUserId(index: number, user: User): number {
    return user.id;
  }

  addUser(): void {
    this.addUserForm = { name: '', job: '' };
    this.createUserError = '';
    this.isAddUserModalOpen = true;
  }

  closeAddUserModal(): void {
    if (this.isCreatingUser) return;
    this.isAddUserModalOpen = false;
  }

  submitCreateUser(): void {
    const name = this.addUserForm.name.trim();
    const job = this.addUserForm.job.trim();

    if (!name || !job) {
      this.createUserError = 'Vui lòng nhập đầy đủ thông tin.';
      return;
    }

    this.createUserError = '';
    this.isCreatingUser = true;
    
    this.userService.createUser({ name, job })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isAddUserModalOpen = false;
          this.addUserForm = { name: '', job: '' };
          this.isCreatingUser = false;
          alert('Thêm người dùng thành công!');
        },
        error: (error) => {
          this.createUserError = 'Không thể tạo người dùng. Vui lòng thử lại.';
          this.isCreatingUser = false;
        }
      });
  }

  editUser(user: User): void {
    this.selectedUser = user;
    const fullName = `${user.first_name} ${user.last_name}`.trim();
    this.editUserForm = { name: fullName, job: '' };
    this.updateUserError = '';
    this.isEditUserModalOpen = true;
  }

  closeEditUserModal(): void {
    if (this.isUpdatingUser) return;
    this.isEditUserModalOpen = false;
    this.selectedUser = null;
    this.editUserForm = { name: '', job: '' };
  }
  
  submitUpdateUser(): void {
    if (!this.selectedUser) return;
    
    const name = this.editUserForm.name.trim();
    const job = this.editUserForm.job.trim();
    
    if (!name || !job) {
      this.updateUserError = 'Vui lòng nhập đầy đủ thông tin.';
      return;
    }
    this.isUpdatingUser = true;
    
    this.userService.updateUser(this.selectedUser.id, { name, job })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isEditUserModalOpen = false;
          this.isUpdatingUser = false;
          this.selectedUser = null;
          alert('Cập nhật người dùng thành công!');
        },
        error: (error) => {
          this.updateUserError = 'Không thể cập nhật người dùng. Vui lòng thử lại.';
          this.isUpdatingUser = false;
        }
      });
  }

  deleteUser(user: User): void {
    const fullName = `${user.first_name} ${user.last_name}`;
    if (!confirm(`Bạn có chắc chắn muốn xóa người dùng "${fullName}" không?`)) return;

    this.isDeletingUser = true;
    this.errorMessage = '';
    
    this.userService.deleteUser(user.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.isDeletingUser = false;
          alert(`Đã xóa người dùng "${fullName}" thành công!`);
        },
        error: (error) => {
          this.errorMessage = 'Không thể xóa người dùng. Vui lòng thử lại.';
          this.isDeletingUser = false;
        }
      });
  }

  handleImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/default-avatar.png';
  }
  
  ngOnDestroy(): void {
      this.destroy$.next();
      this.destroy$.complete();
  }
}