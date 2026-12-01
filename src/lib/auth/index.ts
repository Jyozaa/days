export interface Session {
  user: { id: string; email: string | null };
  accessToken: string | null;
}

export interface AuthProvider {
  signIn(email: string, password: string): Promise<Session>;
  signOut(): Promise<void>;
  getSession(): Promise<Session | null>;
  onAuthStateChange(callback: (session: Session | null) => void): () => void;
  requireAdmin(): Promise<Session>;
}

export class LocalAuth implements AuthProvider {
  private listeners: Array<(session: Session | null) => void> = [];
  private session: Session | null = null;

  async signIn(_email: string, _password: string): Promise<Session> {
    void _password;
    // Development-only: any credentials open a local admin session.
    // Production uses Supabase Auth via supabaseAuth.
    this.session = { user: { id: "admin-local", email: _email || "admin@local" }, accessToken: "local" };
    this.notify();
    return this.session;
  }

  async signOut(): Promise<void> {
    this.session = null;
    this.notify();
  }

  async getSession(): Promise<Session | null> {
    return this.session;
  }

  onAuthStateChange(callback: (session: Session | null) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  async requireAdmin(): Promise<Session> {
    if (!this.session) throw new Error("Not authenticated");
    return this.session;
  }

  private notify() {
    for (const cb of this.listeners) cb(this.session);
  }
}

export const localAuth = new LocalAuth();
