import React, { useState } from 'react';
import { LogIn, UserPlus, AlertCircle, CheckCircle2, ShieldCheck, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function getPasswordStrength(pwd) {
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  return score; // 0..4
}

export default function AuthPage() {
  const { login, register, verifyEmail, resendCode } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'verify'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = getPasswordStrength(password);
  const strengthColors = ['#e5e7eb', '#ef4444', '#f59e0b', '#3b82f6', '#10b981'];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else if (mode === 'register') {
        const res = await register(name, email, password);
        setInfo(res.message || 'Código de verificação enviado ao seu e-mail.');
        setMode('verify');
      } else {
        await verifyEmail(email, code);
      }
    } catch (err) {
      const apiErr = err.response?.data;
      if (apiErr?.requiresVerification) {
        setEmail(apiErr.email || email);
        setMode('verify');
        setInfo('Sua conta ainda precisa ser verificada. Insira o código enviado ao e-mail.');
      } else {
        setError(apiErr?.error || 'Não foi possível concluir a solicitação.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');
    try {
      const res = await resendCode(email);
      setInfo(res.message);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao reenviar código.');
    }
  };

  return (
    <div className="auth-bg">
      <div className="auth-glass-card">
        <div className="px-8 pt-8 pb-5 text-center border-b border-gray-100">
          <div className="inline-flex items-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-lg bg-[#5252D4] text-white font-bold text-lg flex items-center justify-center shadow-sm">
              A
            </div>
            <span className="text-2xl font-bold text-[#5252D4] tracking-tight">Aprovado</span>
          </div>
          <p className="text-xs text-gray-500">
            {mode === 'login'
              ? 'Entre na sua conta para sincronizar seus estudos'
              : mode === 'register'
              ? 'Crie sua conta com um e-mail real para verificação'
              : `Confirmando o e-mail ${email}`}
          </p>
        </div>

        {mode !== 'verify' && (
          <div className="grid grid-cols-2 bg-gray-50 border-b border-gray-200">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfo('');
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
                setInfo('');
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
        )}

        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-[#CC2947] text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{info}</span>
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
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
              />
            </div>
          )}

          {mode !== 'verify' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Senha</label>
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 6}
                  placeholder={
                    mode === 'register'
                      ? 'Mín. 8 chars, 1 letra maiúscula e 1 número'
                      : 'Sua senha'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
                />
                {mode === 'register' && password.length > 0 && (
                  <div className="password-strength-bar">
                    <div
                      className="password-strength-fill"
                      style={{
                        width: `${(strength / 4) * 100}%`,
                        backgroundColor: strengthColors[strength],
                      }}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {mode === 'verify' && (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-gray-600 text-center">
                Digite o código de 6 dígitos enviado para seu e-mail
              </label>
              <input
                type="text"
                required
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 otp-code-input focus:outline-none focus:ring-2 focus:ring-[#5252D4]"
              />
              <div className="flex justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-gray-500 hover:text-gray-700"
                >
                  Voltar ao login
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  className="text-[#5252D4] font-semibold hover:underline"
                >
                  Reenviar código
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#CC2947] hover:bg-[#B01F3B] disabled:opacity-60 text-white text-sm font-medium py-2.5 rounded-full flex items-center justify-center gap-2 transition-colors mt-2 shadow-sm"
          >
            {mode === 'login' ? (
              <LogIn size={16} />
            ) : mode === 'register' ? (
              <UserPlus size={16} />
            ) : (
              <MailCheck size={16} />
            )}
            {submitting
              ? 'Aguarde...'
              : mode === 'login'
              ? 'Entrar no Aprovado'
              : mode === 'register'
              ? 'Cadastrar e Enviar Código'
              : 'Verificar E-mail e Entrar'}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 pt-2">
            <ShieldCheck size={13} className="text-emerald-600" />
            <span>Conexão protegida e verificação de e-mail ativa</span>
          </div>
        </form>
      </div>
    </div>
  );
}
