import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';

const StudyContext = createContext();

export function StudyProvider({ children }) {
  const [subjects, setSubjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);

  // Controle global do Modal de Edição/Criação de Atividade
  const [modalState, setModalState] = useState({ isOpen: false, activity: null, prefill: null });

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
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

  const openActivityModal = (activity = null, prefill = null) => {
    setModalState({ isOpen: true, activity, prefill });
  };

  const closeActivityModal = () => {
    setModalState({ isOpen: false, activity: null, prefill: null });
  };

  const saveActivity = async (payload, activityId = null) => {
    if (activityId) {
      const { data } = await api.put(`/activities/${activityId}`, payload);
      setActivities((prev) => prev.map((a) => (a.id === activityId ? data : a)));
    } else {
      const { data } = await api.post('/activities', payload);
      setActivities((prev) =>
        [data, ...prev].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
      );
    }
    closeActivityModal();
  };

  const deleteActivity = async (activityId) => {
    await api.delete(`/activities/${activityId}`);
    setActivities((prev) => prev.filter((a) => a.id !== activityId));
    closeActivityModal();
  };

  const createSubject = async (name, color) => {
    const { data } = await api.post('/subjects', { name, color });
    setSubjects((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    return data;
  };

  return (
    <StudyContext.Provider
      value={{
        subjects,
        activities,
        loading,
        modalState,
        openActivityModal,
        closeActivityModal,
        saveActivity,
        deleteActivity,
        createSubject,
        refreshData: fetchAll,
      }}
    >
      {children}
    </StudyContext.Provider>
  );
}

export const useStudy = () => useContext(StudyContext);