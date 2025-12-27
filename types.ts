
export enum UserRole {
  MEDICO = 'Médico(a)',
  RADIO_OPERADOR = 'Radio Operador',
  ATENDENTE = 'Atendente',
  MOTORISTA = 'Socorrista',
  ADMIN = 'Administrador'
}

export interface User {
  id: string;
  role: UserRole;
  matricula: string;
  nome: string;
  password?: string;
}

export interface Incident {
  id: string;
  type: string;
  address: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'Crítica';
  status: 'Pendente' | 'Em Atendimento' | 'Concluído';
  timestamp: string;
}
