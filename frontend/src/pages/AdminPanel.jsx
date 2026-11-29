import React, { useEffect, useState } from 'react';
import {
  Users,
  ShieldCheck,
  UserX,
  Activity,
  Ban,
  CheckCircle,
  Trash2,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';

export default function AdminPanel() {
  const [overview, setOverview] = useState({
    stats: { totalUsers: 0, verifiedUsers: 0, blockedUsers: 0, totalActivities: 0 },
    users: [],
    logs: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/admin/overview');
      setOverview(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar painel administrativo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleToggleBlock = async (userId) => {
    try {
      await api.patch(`/admin/users/${userId}/toggle-block`);
      await fetchOverview();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao alterar bloqueio.');
    }
  };

  const handleToggleRole = async (u) => {
    const nextRole = u.role === 'ADMIN' ? 'USER' : 'ADMIN';
    if (!window.confirm(`Alterar perfil de ${u.email} para ${nextRole}?`)) return;
    try {
      await api.patch(`/admin/users/${u.id}/role`, { role: nextRole });
      await fetchOverview();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao alterar perfil.');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Excluir permanentemente a conta "${u.email}" e todos os seus dados?`))
      return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      await fetchOverview();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao excluir conta.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="bg-white rounded-lg border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-light text-gray-800">Painel do Administrador</h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Controle de contas verificadas, suspensão de usuários e auditoria de segurança
          </p>
        </div>

        <button
          onClick={fetchOverview}
          className="bg-[#5252D4] hover:bg-[#4343B8] text-white text-xs font-medium px-4 py-2 rounded-full flex items-center gap-1.5"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Atualizar dados
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-[#CC2947] text-xs p-3.5 rounded-lg">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="admin-kpi-card">
          <div className="flex items-center justify-between text-gray-400 text-xs">
            <span>Total de Contas</span>
            <Users size={16} className="text-[#5252D4]" />
          </div>
          <div className="text-2xl font-bold text-gray-800 mt-2">
            {overview.stats.totalUsers}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="flex items-center justify-between text-gray-400 text-xs">
            <span>E-mails Verificados</span>
            <ShieldCheck size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">
            {overview.stats.verifiedUsers}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="flex items-center justify-between text-gray-400 text-xs">
            <span>Contas Bloqueadas</span>
            <UserX size={16} className="text-[#CC2947]" />
          </div>
          <div className="text-2xl font-bold text-[#CC2947] mt-2">
            {overview.stats.blockedUsers}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="flex items-center justify-between text-gray-400 text-xs">
            <span>Atividades Registradas</span>
            <Activity size={16} className="text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-gray-800 mt-2">
            {overview.stats.totalActivities}
          </div>
        </div>
      </div>

      {/* Tabela de Usuários */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-medium text-gray-700">Usuários Cadastrados</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 text-gray-500 uppercase border-b border-gray-200">
                <th className="py-3 px-4">Nome</th>
                <th className="py-3 px-4">E-mail</th>
                <th className="py-3 px-4">Perfil</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Estudos</th>
                <th className="py-3 px-4">Criado em</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {overview.users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/70">
                  <td className="py-3 px-4 font-semibold text-gray-800">{u.name}</td>
                  <td className="py-3 px-4 text-gray-600">{u.email}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`admin-badge ${
                        u.role === 'ADMIN' ? 'admin-badge-admin' : 'admin-badge-user'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {u.isBlocked ? (
                      <span className="admin-badge admin-badge-blocked">Bloqueado</span>
                    ) : u.emailVerified ? (
                      <span className="admin-badge admin-badge-verified">Verificado</span>
                    ) : (
                      <span className="admin-badge admin-badge-pending">Pendente</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-gray-500">
                    {u._count?.subjects || 0} mat. • {u._count?.activities || 0} ativ.
                  </td>
                  <td className="py-3 px-4 text-gray-400">
                    {new Date(u.createdAt).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handleToggleRole(u)}
                        className="p-1.5 rounded border border-gray-200 text-gray-600 hover:text-[#5252D4] hover:border-[#5252D4]"
                        title="Alternar Admin / User"
                      >
                        <Shield size={13} />
                      </button>
                      <button
                        onClick={() => handleToggleBlock(u.id)}
                        className="p-1.5 rounded border border-gray-200 text-gray-600 hover:text-amber-600 hover:border-amber-500"
                        title={u.isBlocked ? 'Desbloquear conta' : 'Bloquear conta'}
                      >
                        {u.isBlocked ? <CheckCircle size={13} /> : <Ban size={13} />}
                      </button>
                      <button
                        onClick={() => handleDeleteUser(u)}
                        className="p-1.5 rounded border border-gray-200 text-gray-600 hover:text-[#CC2947] hover:border-[#CC2947]"
                        title="Excluir conta"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabela de Logs de Segurança */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-medium text-gray-700">
            Logs de Auditoria & Segurança (Últimos 30 eventos)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 text-gray-500 uppercase border-b border-gray-200">
                <th className="py-2.5 px-4">Data / Hora</th>
                <th className="py-2.5 px-4">Evento</th>
                <th className="py-2.5 px-4">Usuário</th>
                <th className="py-2.5 px-4">IP</th>
                <th className="py-2.5 px-4">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {overview.logs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50/70">
                  <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('pt-BR')}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="admin-badge admin-badge-admin">{log.action}</span>
                  </td>
                  <td className="py-2.5 px-4 text-gray-700">{log.user?.email || '—'}</td>
                  <td className="py-2.5 px-4 font-mono text-gray-400">{log.ip || '—'}</td>
                  <td className="py-2.5 px-4 text-gray-500">{log.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
