import React, { useState } from 'react';
import { LogIn, UserPlus, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Não foi possível concluir a solicitação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        {/* Cabeçalho com logo */}
        <div className="px-8 pt-8 pb-5 text-center border-b border-gray-100">
          <div className="inline-flex items-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-lg bg-[#5252D4] text-white font-bold text-lg flex items-center justify-center shadow-sm">
              A
            </div>
            <span className="text-2xl font-bold text-[#5252D4] tracking-tight">Aprovado</span>
          </div>
          <p className="text-xs text-gray-500">
            {mode === 'login'
              ? 'Entre na sua conta para acompanhar seus estudos'
              : 'Crie sua conta gratuita e organize sua rotina'}
          </p>
        </div>

        {/* Seletor de aba */}
        <div className="grid grid-cols-2 bg-gray-50 border-b border-gray-200">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-3 text-xs font-semibold uppercase tracking-wide transition-colors ${
              mode === 'login'
                ? 'bg-white text-[#5252D4] border-b-2 border-[#5252D4]'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-3 text-xs font-semibold uppercase tracking-wide transition-colors ${
              mode === 'register'
                ? 'bg-white text-[#5252D4] border-b-2 border-[#5252D4]'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Criar Conta
          </button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-[#CC2947] text-xs px-3.5 py-2.5 rounded flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Nome</label>
              <input
                type="text"
                required
                placeholder="Seu nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">E-mail</label>
            <input
              type="email"
              required
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Senha</label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#CC2947] hover:bg-[#B01F3B] disabled:opacity-60 text-white text-sm font-medium py-2.5 rounded-full flex items-center justify-center gap-2 transition-colors mt-2"
          >
            {mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
            {submitting
              ? 'Aguarde...'
              : mode === 'login'
              ? 'Entrar no Aprovado'
              : 'Cadastrar e Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}