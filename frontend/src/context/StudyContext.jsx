import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { api } from '../services/api';

const StudyContext = createContext();

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export function StudyProvider({ children }) {
  const [subjects, setSubjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalState, setModalState] = useState({ isOpen: false, activity: null, prefill: null });

  const fetchAll = useCallback(async () => {
    try {
      const [subRes, actRes] = await Promise.all([
        api.get('/subjects'),
        api.get('/activities'),
      ]);
      setSubjects(subRes.data);
      setActivities(actRes.data);
    } catch (error) {
      console.error('Erro ao sincronizar dados com o backend:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openActivityModal = useCallback((activity = null, prefill = null) => {
    setModalState({ isOpen: true, activity, prefill });
  }, []);

  const closeActivityModal = useCallback(() => {
    setModalState({ isOpen: false, activity: null, prefill: null });
  }, []);

  const saveActivity = useCallback(async (payload, activityId = null) => {
    if (activityId) {
      const { data } = await api.put(`/activities/${activityId}`, payload);
      setActivities((prev) => prev.map((a) => (a.id === activityId ? data : a)));
    } else {
      const { data } = await api.post('/activities', payload);
      setActivities((prev) =>
        [data, ...prev].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
      );
    }
    setModalState({ isOpen: false, activity: null, prefill: null });
  }, []);

  const deleteActivity = useCallback(async (activityId) => {
    await api.delete(`/activities/${activityId}`);
    setActivities((prev) => prev.filter((a) => a.id !== activityId));
    setModalState({ isOpen: false, activity: null, prefill: null });
  }, []);

  const createSubject = useCallback(async (name, color) => {
    const { data } = await api.post('/subjects', { name, color });
    setSubjects((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    return data;
  }, []);

  const updateSubject = useCallback(async (id, name, color) => {
    const { data } = await api.put(`/subjects/${id}`, { name, color });
    setSubjects((prev) =>
      prev.map((s) => (s.id === id ? data : s)).sort((a, b) => a.name.localeCompare(b.name))
    );
    return data;
  }, []);

  const deleteSubject = useCallback(async (id) => {
    await api.delete(`/subjects/${id}`);
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    setActivities((prev) => prev.filter((a) => a.subjectId !== id));
  }, []);

  const addContent = useCallback(async (subjectId, title) => {
    const { data } = await api.post(`/subjects/${subjectId}/contents`, { title });
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId ? { ...s, contents: [...(s.contents || []), data] } : s
      )
    );
    return data;
  }, []);

  const deleteContent = useCallback(async (subjectId, contentId) => {
    await api.delete(`/subjects/contents/${contentId}`);
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? { ...s, contents: (s.contents || []).filter((c) => c.id !== contentId) }
          : s
      )
    );
  }, []);

  const importHistoryXlsx = useCallback(
    async (file) => {
      if (!file) throw new Error('Nenhum arquivo selecionado.');
      if (!file.name.toLowerCase().endsWith('.xlsx')) {
        throw new Error('Formato inválido. Selecione apenas arquivos no formato .xlsx.');
      }

      const fileBase64 = await fileToBase64(file);
      const { data } = await api.post('/history/import', {
        filename: file.name,
        fileBase64,
      });
      await fetchAll();
      return data;
    },
    [fetchAll]
  );

  const exportHistoryXlsx = useCallback(async (filters = {}) => {
    const params = {};
    if (filters.subjectId) params.subjectId = filters.subjectId;
    if (filters.contentId) params.contentId = filters.contentId;
    if (filters.startDate) params.startDate = filters.startDate;
    if (filters.endDate) params.endDate = filters.endDate;

    const response = await api.get('/history/export', {
      params,
      responseType: 'blob',
    });

    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const now = new Date();
    const dateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    link.href = url;
    link.download = `historico-estudos-${dateTag}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const value = useMemo(
    () => ({
      subjects,
      activities,
      loading,
      modalState,
      openActivityModal,
      closeActivityModal,
      saveActivity,
      createActivity: (payload) => saveActivity(payload, null),
      deleteActivity,
      createSubject,
      updateSubject,
      deleteSubject,
      addContent,
      deleteContent,
      importHistoryXlsx,
      exportHistoryXlsx,
      refreshData: fetchAll,
    }),
    [
      subjects,
      activities,
      loading,
      modalState,
      openActivityModal,
      closeActivityModal,
      saveActivity,
      deleteActivity,
      createSubject,
      updateSubject,
      deleteSubject,
      addContent,
      deleteContent,
      importHistoryXlsx,
      exportHistoryXlsx,
      fetchAll,
    ]
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export const useStudy = () => useContext(StudyContext);
