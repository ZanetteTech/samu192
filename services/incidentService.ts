import { supabase } from './supabaseClient';

export interface IncidentData {
  solicitante: string;
  telefone: string;
  endereco: string;
  quadra?: string;
  lote?: string;
  tipo_residencia?: string;
  nome_condominio?: string;
  bloco?: string;
  apartamento?: string;
  referencia?: string;
  motivo: string;
  observacoes?: string;
  priority?: string;
  status: string;
  equipe_no_local?: boolean;
  equipe_tipo?: string;
  coords?: any;
  link_localizacao?: string;
  created_by?: string;
  assigned_to?: string;
  tipo_servico?: string;
  fast_track?: boolean;
  fast_track_status?: string;
  attendant_time?: string;
  doctor_time?: string;
  regulation_finished?: boolean;
  transport_details?: any;
}

export const saveIncidentToSupabase = async (incidentData: IncidentData): Promise<{ success: boolean; error?: any; data?: any }> => {
  try {
    const { data, error } = await supabase
      .from('incidents')
      .insert([incidentData])
      .select();

    if (error) {
      console.error('Erro ao salvar incidente no Supabase:', error);
      return { success: false, error };
    }

    console.log('Incidente salvo no Supabase com sucesso:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Erro inesperado ao salvar incidente:', error);
    return { success: false, error };
  }
};

export const updateIncidentInSupabase = async (id: string, updates: Partial<IncidentData>): Promise<{ success: boolean; error?: any }> => {
  try {
    const { error } = await supabase
      .from('incidents')
      .update(updates)
      .eq('id', id);

    if (error) {
      console.error('Erro ao atualizar incidente no Supabase:', error);
      return { success: false, error };
    }

    console.log('Incidente atualizado no Supabase com sucesso');
    return { success: true };
  } catch (error) {
    console.error('Erro inesperado ao atualizar incidente:', error);
    return { success: false, error };
  }
};

export const getIncidentsFromSupabase = async (): Promise<{ success: boolean; data?: any[]; error?: any }> => {
  try {
    const { data, error } = await supabase
      .from('incidents')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar incidentes do Supabase:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('Erro inesperado ao buscar incidentes:', error);
    return { success: false, error };
  }
};