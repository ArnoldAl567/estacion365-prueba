import { computed, inject, Injectable, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../services/local-operations-api.service';
import { OperationsCredentials } from './access/operations-access';
import { operationsErrorMessage } from '../shared/operations-errors';
@Injectable()
export class OperationsSession {
  private readonly api = inject(LocalOperationsApi);
  readonly user = computed(() => this.api.user());
  readonly initialized = computed(() => this.api.initialized());
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  async initialize(): Promise<boolean> {
    this.loading.set(true);
    this.error.set('');
    try {
      await this.api.bootstrap();
      return !!this.api.user();
    }
    catch (error) {
      this.error.set(operationsErrorMessage(error));
      return false;
    }
    finally {
      this.loading.set(false);
    }
  }
  async signIn(credentials: OperationsCredentials): Promise<boolean> {
    if (this.busy())
      return false;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.api.initialized())
        await this.api.login(credentials.username, credentials.password);
      else
        await this.api.setup(credentials.name, credentials.username, credentials.password, credentials.confirmation, credentials.setupCode);
      return !!this.api.user();
    }
    catch (error) {
      this.error.set(operationsErrorMessage(error));
      return false;
    }
    finally {
      this.busy.set(false);
    }
  }
  async signOut(): Promise<boolean> {
    if (this.busy())
      return false;
    this.busy.set(true);
    try {
      await this.api.logout();
      this.error.set('');
      return true;
    }
    catch (error) {
      this.error.set(operationsErrorMessage(error));
      return false;
    }
    finally {
      this.busy.set(false);
    }
  }
}
