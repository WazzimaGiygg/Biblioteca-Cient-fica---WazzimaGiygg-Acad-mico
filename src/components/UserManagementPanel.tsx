import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Bell,
  Check,
  CheckCircle2,
  Edit3,
  FolderOpen,
  Lock,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import {
  createManagedUserProfile,
  deleteManagedUserProfile,
  fetchAllManagedUsers,
  sendNotificationToUser,
  updateUserAdminRole,
  updateUserBanStatus,
  updateUserDisplayName,
  type ManagedUserRecord,
} from '../services/userManagementService';
import { getInitials } from '../utils/formatters';
import { useToast } from './ToastContainer';

interface UserManagementPanelProps {
  onOpenUserInExplorer: (uid: string) => void;
}

type UserFilter = 'all' | 'admin' | 'active' | 'banned';

export function UserManagementPanel({ onOpenUserInExplorer }: UserManagementPanelProps) {
  const { user, isAdmin } = useAuth();
  const { settings } = useExtensions();
  const { showToast } = useToast();

  const userMgmtConfig = settings.userManagementApp || {};
  const maxUsersPerQuery =
    typeof userMgmtConfig.maxUsersPerQuery === 'number'
      ? Math.max(50, Math.min(1000, Math.round(userMgmtConfig.maxUsersPerQuery)))
      : 500;
  const allowNewUserRecords = userMgmtConfig.allowNewUserRecords !== false;
  const requireBanReason = userMgmtConfig.requireBanReason === true;

  const [users, setUsers] = useState<ManagedUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Inline create user form
  const [createOpen, setCreateOpen] = useState(false);
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [creating, setCreating] = useState(false);

  // Inline action drawers per selected user
  const [editingUser, setEditingUser] = useState<ManagedUserRecord | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');

  const [banTarget, setBanTarget] = useState<ManagedUserRecord | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('');

  const [notifyTarget, setNotifyTarget] = useState<ManagedUserRecord | null>(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyMessage, setNotifyMessage] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ManagedUserRecord | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchAllManagedUsers(maxUsersPerQuery);
      setUsers(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Erro ao listar usuários no Firestore.',
      );
    } finally {
      setLoading(false);
    }
  }, [maxUsersPerQuery]);

  useEffect(() => {
    if (isAdmin) {
      void loadUsers();
    }
  }, [isAdmin, loadUsers]);

  const stats = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.isAdmin).length;
    const banned = users.filter((u) => u.isBanned).length;
    const active = total - banned;
    return { total, admins, active, banned };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'admin' && !u.isAdmin) return false;
      if (filter === 'active' && u.isBanned) return false;
      if (filter === 'banned' && !u.isBanned) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, filter]);

  if (!isAdmin) {
    return null;
  }

  const handleToggleAdmin = async (target: ManagedUserRecord) => {
    setBusyUid(target.uid);
    try {
      const nextVal = !target.isAdmin;
      await updateUserAdminRole(target.uid, nextVal, user?.uid);
      showToast(
        nextVal
          ? `${target.displayName} agora possui privilégios de administrador.`
          : `Privilégio administrativo removido de ${target.displayName}.`,
        'success',
      );
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar permissão.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    const nextBan = !banTarget.isBanned;
    if (nextBan && requireBanReason && !banReasonInput.trim()) {
      showToast('Informe um motivo obrigatório para banir esta conta.', 'error');
      return;
    }
    setBusyUid(banTarget.uid);
    try {
      await updateUserBanStatus(banTarget.uid, nextBan, banReasonInput, user?.uid);
      showToast(
        nextBan
          ? `Conta ${banTarget.displayName} banida.`
          : `Acesso de ${banTarget.displayName} restaurado.`,
        'success',
      );
      setBanTarget(null);
      setBanReasonInput('');
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar bloqueio.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusyUid(editingUser.uid);
    try {
      await updateUserDisplayName(editingUser.uid, editDisplayName);
      showToast(`Nome de ${editingUser.email || editingUser.uid} atualizado.`, 'success');
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar nome.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyTarget) return;
    setBusyUid(notifyTarget.uid);
    try {
      await sendNotificationToUser(notifyTarget.uid, notifyTitle, notifyMessage);
      showToast(`Notificação enviada para ${notifyTarget.displayName}.`, 'success');
      setNotifyTarget(null);
      setNotifyTitle('');
      setNotifyMessage('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar notificação.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createManagedUserProfile({
        uid: newUid,
        email: newEmail,
        displayName: newDisplayName,
        isAdmin: newIsAdmin,
      });
      showToast(`Registro de usuário "${newDisplayName || newEmail}" criado em /users.`, 'success');
      setCreateOpen(false);
      setNewUid('');
      setNewEmail('');
      setNewDisplayName('');
      setNewIsAdmin(false);
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar registro de usuário.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyUid(deleteTarget.uid);
    try {
      await deleteManagedUserProfile(deleteTarget.uid, user?.uid);
      showToast(`Registro Firestore de ${deleteTarget.displayName} removido.`, 'success');
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover registro.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            <span>Gerenciamento de Usuários (Coleção /users)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Administre privilégios de administrador, bloqueios, perfis cadastrados, notificações e acesso direto no navegador de arquivos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            disabled={!allowNewUserRecords}
            title={
              allowNewUserRecords
                ? 'Cadastrar novo registro em /users'
                : 'Desativado em /sistema/gestao_usuarios.app'
            }
            onClick={() => {
              if (!allowNewUserRecords) return;
              setCreateOpen((v) => !v);
              setEditingUser(null);
              setBanTarget(null);
              setNotifyTarget(null);
              setDeleteTarget(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Novo Registro</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Total de Usuários</span>
          <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '...' : stats.total}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Administradores</span>
          <span className="text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
            {loading ? '...' : stats.admins}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Contas Ativas</span>
          <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {loading ? '...' : stats.active}
          </span>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 block">Contas Banidas</span>
          <span
            className={`text-lg font-bold tabular-nums ${
              stats.banned > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {loading ? '...' : stats.banned}
          </span>
        </div>
      </div>

      {/* Inline Create User Form */}
      {createOpen && (
        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-900 dark:text-white">
              Cadastrar Registro de Usuário em /users (Firestore)
            </span>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newUid}
              onChange={(e) => setNewUid(e.target.value)}
              placeholder="UID do Firebase Auth"
              required
              className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="email@exemplo.com"
              required
              className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
            />
            <input
              type="text"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="Nome de exibição"
              className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={newIsAdmin}
                onChange={(e) => setNewIsAdmin(e.target.checked)}
                className="accent-[#1a5f7a] w-4 h-4"
              />
              <span>Conceder privilégio de Administrador</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{creating ? 'Salvando...' : 'Salvar Usuário'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome, e-mail ou UID..."
            className="w-full pl-8 pr-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
          />
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `Todos (${stats.total})` },
              { id: 'admin', label: `Admins (${stats.admins})` },
              { id: 'active', label: `Ativos (${stats.active})` },
              { id: 'banned', label: `Banidos (${stats.banned})` },
            ] as { id: UserFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 min-h-[32px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Edit Display Name */}
      {editingUser && (
        <form
          onSubmit={(e) => void handleSaveDisplayName(e)}
          className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs"
        >
          <span className="font-semibold text-slate-800 dark:text-slate-100 shrink-0">
            Editar nome ({editingUser.email || editingUser.uid}):
          </span>
          <input
            type="text"
            value={editDisplayName}
            onChange={(e) => setEditDisplayName(e.target.value)}
            required
            className="flex-1 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={busyUid === editingUser.uid}
              className="px-3.5 min-h-[36px] rounded-lg bg-[#1a5f7a] text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Inline Ban / Unban Bar */}
      {banTarget && (
        <form
          onSubmit={(e) => void handleConfirmBan(e)}
          className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5 text-xs"
        >
          <div className="font-bold text-amber-900 dark:text-amber-200">
            {banTarget.isBanned
              ? `Restaurar acesso de ${banTarget.displayName}?`
              : `Banir conta de ${banTarget.displayName} (${banTarget.email || banTarget.uid})`}
          </div>
          {!banTarget.isBanned && (
            <input
              type="text"
              value={banReasonInput}
              onChange={(e) => setBanReasonInput(e.target.value)}
              required={requireBanReason}
              placeholder={
                requireBanReason
                  ? 'Motivo obrigatório do bloqueio (ex: violação dos termos de uso)'
                  : 'Motivo do bloqueio (ex: violação dos termos de uso)'
              }
              className="w-full px-3 min-h-[36px] rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
            />
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setBanTarget(null);
                setBanReasonInput('');
              }}
              className="px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyUid === banTarget.uid}
              className={`px-4 min-h-[36px] rounded-lg text-white font-semibold cursor-pointer disabled:opacity-50 ${
                banTarget.isBanned
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-rose-700 hover:bg-rose-800'
              }`}
            >
              {banTarget.isBanned ? 'Confirmar Desbloqueio' : 'Confirmar Banimento'}
            </button>
          </div>
        </form>
      )}

      {/* Inline Send Notification Bar */}
      {notifyTarget && (
        <form
          onSubmit={(e) => void handleSendNotification(e)}
          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
              <span>Enviar notificação para {notifyTarget.displayName}</span>
            </span>
            <button
              type="button"
              onClick={() => setNotifyTarget(null)}
              className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            type="text"
            value={notifyTitle}
            onChange={(e) => setNotifyTitle(e.target.value)}
            placeholder="Título da notificação"
            required
            className="w-full px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
          />
          <textarea
            value={notifyMessage}
            onChange={(e) => setNotifyMessage(e.target.value)}
            placeholder="Escreva a mensagem para o usuário..."
            required
            rows={2}
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNotifyTarget(null)}
              className="px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyUid === notifyTarget.uid}
              className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </div>
        </form>
      )}

      {/* Inline Delete Confirmation */}
      {deleteTarget && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Excluir o registro de perfil Firestore de <strong>{deleteTarget.displayName}</strong>{' '}
              (<code>/users/{deleteTarget.uid}.json</code>)? A conta no Firebase Authentication não é removida aqui.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busyUid === deleteTarget.uid}
              onClick={() => void handleConfirmDelete()}
              className="px-3.5 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              Confirmar Exclusão
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      {loadError ? (
        <div className="p-6 text-center space-y-2">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 break-words">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="px-4 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="py-10 text-center text-slate-500 dark:text-slate-400 space-y-1">
          <Users className="w-10 h-10 mx-auto opacity-40" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Nenhum usuário encontrado
          </p>
          <p className="text-xs">
            Ajuste o filtro ou clique em Atualizar para sincronizar a coleção /users.
          </p>
        </div>
      ) : (
        <div className="-mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Usuário</th>
                <th className="py-2.5 pr-4 font-semibold">Papel</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 pr-4 font-semibold hidden md:table-cell">Cadastro</th>
                <th className="py-2.5 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((item) => {
                const isSelf = user?.uid === item.uid;
                const locked = item.isRootAdmin || isSelf;
                const busy = busyUid === item.uid;
                return (
                  <tr
                    key={item.uid}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-4 min-w-[220px]">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1a5f7a] to-[#0d3b4f] text-white text-[11px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                          {item.photoURL ? (
                            <img
                              src={item.photoURL}
                              alt={item.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            getInitials(item.displayName)
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.displayName}
                            {isSelf && (
                              <span className="ml-1.5 text-[10px] font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
                                (você)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.email || 'Sem e-mail'} ·{' '}
                            <span className="font-mono">{item.uid.slice(0, 12)}…</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      {item.isRootAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-[10px] uppercase">
                          <Lock className="w-3 h-3" />
                          Admin Raiz
                        </span>
                      ) : item.isAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-[#1a5f7a] dark:text-[#61a5c2] font-bold text-[10px] uppercase">
                          <ShieldCheck className="w-3 h-3" />
                          Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[10px] uppercase">
                          Usuário
                        </span>
                      )}
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      {item.isBanned ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold text-[10px] uppercase">
                            <Ban className="w-3 h-3" />
                            Banido
                          </span>
                          {item.banReason && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 max-w-[180px] truncate">
                              {item.banReason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-bold text-[10px] uppercase">
                          <CheckCircle2 className="w-3 h-3" />
                          Ativo
                        </span>
                      )}
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap tabular-nums text-slate-500 dark:text-slate-400 hidden md:table-cell">
                      {item.createdAt
                        ? item.createdAt.toLocaleDateString('pt-BR')
                        : '—'}
                    </td>

                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={locked || busy}
                          onClick={() => void handleToggleAdmin(item)}
                          title={
                            locked
                              ? 'Protegido (Admin raiz ou própria conta)'
                              : item.isAdmin
                                ? 'Remover Admin'
                                : 'Promover a Admin'
                          }
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {item.isAdmin ? (
                            <ShieldOff className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={locked || busy}
                          onClick={() => {
                            setBanTarget(item);
                            setBanReasonInput(item.banReason || '');
                            setEditingUser(null);
                            setNotifyTarget(null);
                            setDeleteTarget(null);
                            setCreateOpen(false);
                          }}
                          title={
                            locked
                              ? 'Protegido (Admin raiz ou própria conta)'
                              : item.isBanned
                                ? 'Desbanir usuário'
                                : 'Banir usuário'
                          }
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {item.isBanned ? (
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Ban className="w-3.5 h-3.5 text-rose-600" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingUser(item);
                            setEditDisplayName(item.displayName);
                            setBanTarget(null);
                            setNotifyTarget(null);
                            setDeleteTarget(null);
                            setCreateOpen(false);
                          }}
                          title="Editar nome"
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setNotifyTarget(item);
                            setNotifyTitle('');
                            setNotifyMessage('');
                            setEditingUser(null);
                            setBanTarget(null);
                            setDeleteTarget(null);
                            setCreateOpen(false);
                          }}
                          title="Enviar notificação"
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenUserInExplorer(item.uid)}
                          title="Abrir arquivo /users/<uid>.json no navegador de arquivos"
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                        </button>

                        <button
                          type="button"
                          disabled={locked || busy}
                          onClick={() => {
                            setDeleteTarget(item);
                            setEditingUser(null);
                            setBanTarget(null);
                            setNotifyTarget(null);
                            setCreateOpen(false);
                          }}
                          title={
                            locked
                              ? 'Protegido (Admin raiz ou própria conta)'
                              : 'Excluir registro Firestore'
                          }
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
