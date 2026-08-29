import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UserService } from '../services/user';
import { Component, OnInit, OnDestroy } from '@angular/core'; 
import { Subscription, map, BehaviorSubject, debounceTime,Subject } from 'rxjs'; // Import thêm BehaviorSubject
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
  // 1. Tạo MỘT CÁI GIỎ chứa tất cả Subscription
  private subs = new Subscription();

  // ==========================================
  // KHO TRẠNG THÁI (STATE) - THAY THẾ MẢNG USERS CŨ
  // ==========================================
  private usersSubject = new BehaviorSubject<User[]>([]);
  public users$ = this.usersSubject.asObservable();

  searchKeyword = '';
  
  // ĐOẠN MỚI THÊM: "Microphone" để hứng phím gõ
  private searchSubject = new Subject<string>();
  
  // Dữ liệu dùng để hiển thị ra HTML
  filteredUsers: User[] = [];

  // UI STATE
  isLoading = false;
  errorMessage = '';
  // SEARCH
  // PAGINATION
  currentPage = 1;
  totalPages = 1;

  // ADD USER
  isAddUserModalOpen = false;
  isCreatingUser = false;
  createUserError = '';
  addUserForm = {
    name: '',
    job: ''
  };

  // EDIT USER
  isEditUserModalOpen = false;
  isUpdatingUser = false;
  updateUserError = '';
  selectedUser: User | null = null;
  editUserForm = {
    name: '',
    job: ''
  };

  constructor(
    private userService: UserService
  ) {}
  
  // INIT
  ngOnInit(): void {
    // 1. Vẫn gọi hàm lấy API ban đầu
    this.loadUsers();

    // 2. LẮNG NGHE SỰ KIỆN TỪ SERVICE (Trạm phát thanh)
    this.subs.add(
      this.userService.userUpdated$.subscribe({
        next: (event) => {
          console.log('[Trạm phát thanh] Phát hiện User thay đổi:', event);
          
          // Lấy dữ liệu hiện tại đang có trong kho
          const currentUsers = this.usersSubject.value; 

          // Biến đổi dữ liệu và NHÉT LẠI VÀO KHO (Cập nhật State)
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
      })
    );

    // 3. LẮNG NGHE KHO TRẠNG THÁI ĐỂ CẬP NHẬT GIAO DIỆN
    this.subs.add(
    this.searchSubject.pipe(
      debounceTime(500) // Khúc này là phép thuật: Đợi 500ms im lặng mới chạy tiếp
    ).subscribe(keyword => {
      console.log('[Search] Đã ngừng gõ, bắt đầu lọc:', keyword);
      this.searchKeyword = keyword; 
      this.onSearch(); // Gọi hàm lọc mảng
    })
  );
  }
  onKeywordChange(keyword: string): void {
    this.searchSubject.next(keyword);
  }

  // GET USERS
  loadUsers(): void {
    console.log(
      '[UserList] Loading users...'
    );
    this.isLoading = true;
    this.errorMessage = '';
    this.subs.add( this.userService
      .getUsers(this.currentPage)
       .pipe(
        map(response => ({
          users: response.data,
          page: response.page,
          totalPages: response.total_pages
        }))
      )
      .subscribe({
        // SUCCESS
       next: (result) => {

         // ĐỔ DATA VÀO KHO THAY VÌ GÁN MẢNG TRỰC TIẾP
         this.usersSubject.next(result.users); 

         this.currentPage = result.page;
         this.totalPages = result.totalPages;
         this.isLoading = false;
       },
        // ERROR
        error: (error) => {
          console.error(
            '[UserList] Failed to load users:',
            error
          );
          this.errorMessage =
            'Không thể tải danh sách người dùng. Vui lòng thử lại.';
          this.isLoading = false;
        }
      })
    );
  }

  // SEARCH
  onSearch(): void {
    const keyword = this.searchKeyword.trim().toLowerCase();
    
    // Lấy dữ liệu trực tiếp từ Kho trạng thái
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

  // ==========================================
  // PAGINATION
  // ==========================================
  goToPage(page: number): void {
    if (
      page < 1 ||
      page > this.totalPages ||
      page === this.currentPage
    ) {
      return;
    }
    this.currentPage = page;
    this.searchKeyword = '';
    this.loadUsers();
  }

  // ==========================================
  // TRACK BY
  // ==========================================
  trackByUserId(
    index: number,
    user: User
  ): number {
    return user.id;
  }

  // ==========================================
  // ADD USER
  // ==========================================
  addUser(): void {
    console.log('[UserList] Add user clicked');
    this.addUserForm = {
      name: '',
      job: ''
    };
    this.createUserError = '';
    this.isAddUserModalOpen = true;
  }

  closeAddUserModal(): void {
    if (this.isCreatingUser) {
      return;
    }
    this.isAddUserModalOpen = false;
  }

  submitCreateUser(): void {
    console.log(
      '[UserList] Creating user:',
      this.addUserForm
    );

    const name = this.addUserForm.name.trim();
    const job = this.addUserForm.job.trim();

    if (!name) {
      this.createUserError = 'Vui lòng nhập tên người dùng.';
      return;
    }
    if (!job) {
      this.createUserError = 'Vui lòng nhập công việc.';
      return;
    }

    this.createUserError = '';
    this.isCreatingUser = true;
    
    this.subs.add(
    this.userService
      .createUser({
        name,
        job
      })
      .subscribe({
        next: (response) => {
          console.log('[UserList] User created successfully:', response);
          this.isAddUserModalOpen = false;
          this.addUserForm = { name: '', job: '' };
          this.isCreatingUser = false;
          alert('Thêm người dùng thành công!');
        },
        error: (error) => {
          console.error('[UserList] Failed to create user:', error);
          this.createUserError = 'Không thể tạo người dùng. Vui lòng thử lại.';
          this.isCreatingUser = false;
        }
      })
    );
  }

  // ==========================================
  // EDIT USER
  // ==========================================
  editUser(user: User): void {
    console.log('[UserList] Edit user:', user);
    this.selectedUser = user;
    const fullName = `${user.first_name} ${user.last_name}`.trim();
    this.editUserForm = {
      name: fullName,
      job: ''
    };
    this.updateUserError = '';
    this.isEditUserModalOpen = true;
  }

  closeEditUserModal(): void {
    if (this.isUpdatingUser) {
      return;
    }
    this.isEditUserModalOpen = false;
    this.updateUserError = '';
    this.selectedUser = null;
    this.editUserForm = { name: '', job: '' };
  }
  
  submitUpdateUser(): void {
    if (!this.selectedUser) {
      return;
    }
    console.log('[UserList] Updating user:', this.selectedUser.id);
    const name = this.editUserForm.name.trim();
    const job = this.editUserForm.job.trim();
    
    if (!name) {
      this.updateUserError = 'Vui lòng nhập tên người dùng.';
      return;
    }
    if (!job) {
      this.updateUserError = 'Vui lòng nhập công việc.';
      return;
    }
    this.updateUserError = '';
    this.isUpdatingUser = true;
    
    this.subs.add(
    this.userService
      .updateUser(
        this.selectedUser.id,
        { name, job }
      )
      .subscribe({
        next: (response) => {
          console.log('[UserList] User updated successfully:', response);
          this.isEditUserModalOpen = false;
          this.isUpdatingUser = false;
          this.selectedUser = null;
          alert('Cập nhật người dùng thành công!');
        },
        error: (error) => {
          console.error('[UserList] Failed to update user:', error);
          this.updateUserError = 'Không thể cập nhật người dùng. Vui lòng thử lại.';
          this.isUpdatingUser = false;
        }
      })
    );
  }

  // ==========================================
  // DELETE USER
  // ==========================================
  deleteUser(user: User): void {
    console.log('[UserList] Delete user:', user);
    const fullName = `${user.first_name} ${user.last_name}`;
    const confirmed = confirm(`Bạn có chắc chắn muốn xóa người dùng "${fullName}" không?`);

    if (!confirmed) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    
    this.subs.add(
    this.userService
      .deleteUser(user.id)
      .subscribe({
        next: () => {
          console.log('[UserList] User deleted successfully:', user.id);
          this.isLoading = false;
          alert(`Đã xóa người dùng "${fullName}" thành công!`);
        },
        error: (error) => {
          console.error('[UserList] Failed to delete user:', error);
          this.errorMessage = 'Không thể xóa người dùng. Vui lòng thử lại.';
          this.isLoading = false;
        }
      })
    );
  }

  // ==========================================
  // IMAGE ERROR
  // ==========================================
  handleImageError(
    event: Event
  ): void {
    const image = event.target as HTMLImageElement;
    image.src = 'assets/default-avatar.png';
  }
  
  ngOnDestroy(): void {
      this.subs.unsubscribe();
  }
}