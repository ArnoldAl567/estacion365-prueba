import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LocalOperationsApi } from '../../../../services/local-operations-api.service';
import { STAFF_ROLES, StaffRole, StaffUser } from '../../../../models/operations.models';
import { createListPagination } from '../../../../services/list-pagination';
import { RemovalConfirmation } from '../../../../services/removal-confirmation.service';
import { ListPagination } from '../../../../components/list-pagination/list-pagination';
import { RecordDialog } from '../../../../components/record-dialog/record-dialog';
import { OperationsNotices } from '../../shared/operations-notices';
import { operationsErrorMessage } from '../../shared/operations-errors';
interface StaffForm {
  id?: number;
  name: string;
  username: string;
  role: StaffRole;
  password: string;
}
@Component({ selector: 'app-operations-team', imports: [FormsModule, ListPagination, RecordDialog], templateUrl: './operations-team.html', styleUrl: './operations-team.scss' })
export class OperationsTeam implements OnInit, OnDestroy {
  readonly api = inject(LocalOperationsApi);
  readonly removalConfirmation = inject(RemovalConfirmation);
  private readonly notices = inject(OperationsNotices);
  readonly busy = signal(false);
  readonly error = signal('');
  private requestId = 0;
  private destroyed = false;
  readonly users = signal<StaffUser[]>([]);
  readonly userPager = createListPagination(() => this.users());
  readonly staffForm = signal<StaffForm | null>(null);
  readonly roleLabels = STAFF_ROLES;
  readonly roles = Object.entries(STAFF_ROLES);
  readonly roleAccess = [
    ['Mesero', 'Toma pedidos por mesa, consulta la carta digital de los clientes, edita pedidos, consulta el historial y registra entregas o cancelaciones.'],
    ['Cocina', 'Actualiza comandas, registra entregas y consulta los pedidos.'],
    ['Caja', 'Administra turnos, cobra pedidos y cierra mesas.'],
    ['Inventario', 'Gestiona insumos, compras, recetas, producción y consumo.'],
    ['Administrador', 'Tiene acceso a todos los módulos, incluidos reportes y configuración.'],
  ];
  ngOnInit(): void { void this.loadUsers(); }
  ngOnDestroy(): void { this.destroyed = true; this.requestId++; this.staffForm.set(null); }
  async loadUsers(): Promise<void> {
    const request = ++this.requestId;
    try {
      const result = await this.api.users();
      if (request === this.requestId)
        this.users.set(result.users);
    }
    catch (error) {
      if (request === this.requestId)
        this.error.set(operationsErrorMessage(error));
    }
  }
  editUser(user?: StaffUser): void {
    this.staffForm.set(user
      ? { id: user.id, name: user.name, username: user.username, role: user.role, password: '' }
      : { name: '', username: '', role: 'kitchen', password: '' });
  }
  async saveUser(): Promise<void> {
    const form = this.staffForm();
    if (!form || this.busy())
      return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (form.id) {
        const result = await this.api.updateUser(form.id, {
          name: form.name,
          role: form.role,
          ...(form.password ? { password: form.password } : {}),
        });
        if (this.destroyed)
          return;
        if (this.api.user()?.id === form.id)
          this.api.user.set(result.user);
      }
      else
        await this.api.createUser({
          name: form.name,
          username: form.username,
          role: form.role,
          password: form.password,
        });
      if (this.destroyed)
        return;
      this.staffForm.set(null);
      await this.loadUsers();
      if (!this.destroyed)
        this.notices.show('Acceso del equipo guardado.');
    }
    catch (error) {
      this.error.set(operationsErrorMessage(error));
    }
    finally {
      this.busy.set(false);
    }
  }
  async toggleUser(user: StaffUser): Promise<void> {
    if (this.busy())
      return;
    if (user.active && !(await this.removalConfirmation.ask('Desactivar acceso', 'Se desactivará el acceso de «' + user.name + '».', 'Desactivar acceso')))
      return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.updateUser(user.id, { active: !user.active });
      if (this.destroyed)
        return;
      await this.loadUsers();
      if (!this.destroyed)
        this.notices.show(`${user.name} · acceso ${user.active ? 'desactivado' : 'activado'}.`);
    }
    catch (error) {
      this.error.set(operationsErrorMessage(error));
    }
    finally {
      this.busy.set(false);
    }
  }
}
