import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UserService } from '../services/user';
import { Component, OnInit, OnDestroy } from '@angular/core'; 
// ĐÃ XÓA Subscription, THÊM takeUntil
import { map, BehaviorSubject, debounceTime, Subject, distinctUntilChanged, filter, switchMap, concatMap, takeUntil } from 'rxjs'; 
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
  
  // ==========================================
  // RXJS LIFECYCLE (THAY THẾ SUBSCRIPTION BAG)
  // ==========================================
  private destroy$ = new Subject<void>();

  // ==========================================
  // KHO TRẠNG THÁI (STATE)
  // ==========================================
  private usersSubject = new BehaviorSubject<User[]>([]);
  public users$ = this.usersSubject.asObservable();

  searchKeyword = '';
  private searchSubject = new Subject<string>();
  private pageSubject = new Subject<number>();
  private createUserQueueSubject = new Subject<CreateUserRequest>();
  
  filteredUsers: User[] = [];

  isLoading = false;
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
  
  // INIT
  ngOnInit(): void {

    // 1. LẮNG NGHE CHUYỂN TRANG
    this.pageSubject.pipe(
      switchMap(page => {
        console.log(`[Pagination] Đang tải trang ${page}... hủy các yêu cầu trang cũ nếu có!`);
        this.isLoading = true;
        this.errorMessage = '';
        
        return this.userService.getUsers(page).pipe(
          map(response => ({
            users: response.data,
            page: response.page,
            totalPages: response.total_pages
          }))
        );
      }),
      takeUntil(this.destroy$) // <--- TỰ HỦY KHI COMPONENT CHẾT
    ).subscribe({
      next: (result) => {
        this.usersSubject.next(result.users); 
        this.currentPage = result.page;
        this.totalPages = result.totalPages;
        this.isLoading = false;
      },
      error: (error) => {
        console.error('[UserList] Failed to load users:', error);
        this.errorMessage = 'Không thể tải danh sách người dùng. Vui lòng thử lại.';
        this.isLoading = false;
      }
    });

    this.loadUsers();

    // 2. LẮNG NGHE TRẠM PHÁT THANH CRUD
    this.userService.userUpdated$
      .pipe(takeUntil(this.destroy$)) // <--- TỰ HỦY KHI COMPONENT CHẾT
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

    // 3. LẮNG NGHE KHO TRẠNG THÁI (ĐỂ CẬP NHẬT GIAO DIỆN)
    this.users$
      .pipe(takeUntil(this.destroy$)) // <--- TỰ HỦY KHI COMPONENT CHẾT
      .subscribe(() => {
        this.onSearch(); 
      });

    // 4. LẮNG NGHE Ô TÌM KIẾM
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      filter(keyword => keyword.trim().length >= 2),
      takeUntil(this.destroy$) // <--- TỰ HỦY KHI COMPONENT CHẾT (Luôn đặt ở cuối Pipeline)
    ).subscribe(keyword => {
      console.log('[Search] Đã qua cổng filter, bắt đầu lọc:', keyword);
      this.searchKeyword = keyword; 
      this.onSearch(); 
    });

    // 5. LẮNG NGHE HÀNG ĐỢI TẠO USER 
    this.createUserQueueSubject.pipe(
      concatMap(userReq => {
        console.log(`[Import Queue] Bắt đầu gọi API tạo: ${userReq.name}...`);
        return this.userService.createUser(userReq);
      }),
      takeUntil(this.destroy$) // <--- TỰ HỦY KHI COMPONENT CHẾT
    ).subscribe({
      next: (response) => {
        console.log(`[Import Queue] ✅ Đã tạo XONG: ${response.name}`);
      },
      error: (error) => {
        console.error(`[Import Queue] ❌ Lỗi tạo user:`, error);
      }
    });
  }

  onKeywordChange(keyword: string): void {
    this.searchSubject.next(keyword);
  }

  loadUsers(): void {
    this.pageSubject.next(this.currentPage);
  }

  onSearch(): void {
    const keyword = this.searchKeyword.trim().toLowerCase();
    const currentUsers = this.usersSubject.value;

    if (!keyword) {
      this.filteredUsers = [...currentUsers];
      return;
    }

    this.filteredUsers = currentUsers.filter(user =>
      user.first_name.toLowerCase().includes(keyword) ||
      user.last_name.toLowerCase().includes(keyword) ||
      user.email.toLowerCase().includes(keyword)
    );
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.searchKeyword = '';
    this.loadUsers();
  }

  trackByUserId(index: number, user: User): number {
    return user.id;
  }

  importDemoUsers(): void {
    const fakeUsers: CreateUserRequest[] = [
      { name: 'Nguyễn Văn Import 1', job: 'Dev' },
      { name: 'Trần Thị Import 2', job: 'Test' },
      { name: 'Lê Văn Import 3', job: 'PM' }
    ];

    console.log('🚀 Bấm nút Import: Ném cùng lúc 3 user vào hàng đợi!');
    
    fakeUsers.forEach(u => {
      this.createUserQueueSubject.next(u);
    });

    alert('Đang chạy import tuần tự. Bật Console (F12) để xem concatMap xử lý nhé!');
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

  // KHÔNG CẦN TAKEUNTIL CHO HTTP REQUEST LẺ VÌ NÓ SẼ TỰ COMPLETE
  submitCreateUser(): void {
    const name = this.addUserForm.name.trim();
    const job = this.addUserForm.job.trim();

    if (!name || !job) {
      this.createUserError = 'Vui lòng nhập đầy đủ thông tin.';
      return;
    }

    this.createUserError = '';
    this.isCreatingUser = true;
    
    this.userService.createUser({ name, job }).subscribe({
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
  
  // KHÔNG CẦN TAKEUNTIL CHO HTTP REQUEST LẺ
  submitUpdateUser(): void {
    if (!this.selectedUser) return;
    
    const name = this.editUserForm.name.trim();
    const job = this.editUserForm.job.trim();
    
    if (!name || !job) {
      this.updateUserError = 'Vui lòng nhập đầy đủ thông tin.';
      return;
    }
    this.isUpdatingUser = true;
    
    this.userService.updateUser(this.selectedUser.id, { name, job }).subscribe({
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

  // KHÔNG CẦN TAKEUNTIL CHO HTTP REQUEST LẺ
  deleteUser(user: User): void {
    const fullName = `${user.first_name} ${user.last_name}`;
    if (!confirm(`Bạn có chắc chắn muốn xóa người dùng "${fullName}" không?`)) return;

    this.isLoading = true;
    this.errorMessage = '';
    
    this.userService.deleteUser(user.id).subscribe({
      next: () => {
        this.isLoading = false;
        alert(`Đã xóa người dùng "${fullName}" thành công!`);
      },
      error: (error) => {
        this.errorMessage = 'Không thể xóa người dùng. Vui lòng thử lại.';
        this.isLoading = false;
      }
    });
  }

  handleImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/default-avatar.png';
  }
  
  // KÍCH HOẠT NGÒI NỔ KHI COMPONENT BỊ HỦY
  ngOnDestroy(): void {
      this.destroy$.next();
      this.destroy$.complete();
  }
}