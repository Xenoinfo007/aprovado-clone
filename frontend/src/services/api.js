import axios from 'axios';

const desktopApiUrl =
  typeof window !== 'undefined' ? window.aprovadoConfig?.apiUrl : null;

export const api = axios.create({
  baseURL: desktopApiUrl || import.meta.env.VITE_API_URL || 'http://127.0.0.1:3333/api',
});
