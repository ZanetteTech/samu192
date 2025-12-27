-- Script de migração seguro para o SAMU 192 no Supabase
-- Este script NÃO causa erros se tabelas ou políticas já existirem

-- 1. Verificar e criar extensão UUID se necessário
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Criar tabelas apenas se não existirem
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL PRIMARY KEY,
  email TEXT,
  nome TEXT,
  role TEXT CHECK (role IN ('Médico(a)', 'Radio Operador', 'Atendente', 'Socorrista')),
  matricula TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  solicitante TEXT,
  telefone TEXT,
  endereco TEXT,
  quadra TEXT,
  lote TEXT,
  tipo_residencia TEXT,
  nome_condominio TEXT,
  bloco TEXT,
  apartamento TEXT,
  referencia TEXT,
  motivo TEXT,
  observacoes TEXT,
  priority TEXT CHECK (priority IN ('Baixa', 'Média', 'Alta', 'Crítica')),
  status TEXT CHECK (status IN ('Pendente', 'Em Regulação', 'Despachado', 'Concluído', 'Cancelado')) DEFAULT 'Pendente',
  equipe_no_local BOOLEAN DEFAULT FALSE,
  equipe_tipo TEXT,
  coords JSONB,
  link_localizacao TEXT,
  created_by UUID REFERENCES public.profiles(id),
  assigned_to UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.units (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT CHECK (type IN ('Advanced', 'Basic', 'Moto', 'Helicoptero')),
  status TEXT CHECK (status IN ('LIVRE', 'OCUPADO', 'MANUTENÇÃO')) DEFAULT 'LIVRE',
  current_incident_id UUID REFERENCES public.incidents(id),
  team JSONB DEFAULT '{}'::jsonb,
  plate TEXT,
  phone TEXT,
  base TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS user_presence (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_role TEXT NOT NULL,
    is_online BOOLEAN DEFAULT false,
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_typing BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_rooms (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT,
    type TEXT NOT NULL CHECK (type IN ('direct', 'group', 'incident')),
    incident_id TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_participants (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    room_id UUID REFERENCES chat_rooms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_role TEXT NOT NULL,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(room_id, user_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    room_id UUID REFERENCES chat_rooms(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    content TEXT NOT NULL,
    message_type TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'audio', 'file', 'system')),
    file_url TEXT,
    file_name TEXT,
    file_size INTEGER,
    is_edited BOOLEAN DEFAULT false,
    is_deleted BOOLEAN DEFAULT false,
    delivered_to JSONB DEFAULT '[]',
    read_by JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Habilitar RLS nas tabelas (se não estiver habilitado)
DO $$
BEGIN
    -- Profiles
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'profiles' AND schemaname = 'public') THEN
        ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    END IF;
    
    -- Incidents
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'incidents' AND schemaname = 'public') THEN
        ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
    END IF;
    
    -- Units
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'units' AND schemaname = 'public') THEN
        ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
    END IF;
    
    -- Chat tables
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'user_presence') THEN
        ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'chat_rooms') THEN
        ALTER TABLE chat_rooms ENABLE ROW LEVEL SECURITY;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'chat_participants') THEN
        ALTER TABLE chat_participants ENABLE ROW LEVEL SECURITY;
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'chat_messages') THEN
        ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
    END IF;
END$$;

-- 4. Criar políticas de segurança apenas se não existirem
-- Função auxiliar para criar políticas com segurança
CREATE OR REPLACE FUNCTION safe_create_policy(
    policy_name TEXT,
    table_name TEXT,
    schema_name TEXT,
    policy_sql TEXT
) RETURNS void AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE policyname = policy_name 
        AND tablename = table_name 
        AND schemaname = schema_name
    ) THEN
        EXECUTE policy_sql;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Políticas para profiles
SELECT safe_create_policy(
    'Perfis são visíveis para todos os usuários autenticados',
    'profiles',
    'public',
    'CREATE POLICY "Perfis são visíveis para todos os usuários autenticados" ON public.profiles FOR SELECT USING (auth.role() = ''authenticated'')'
);

SELECT safe_create_policy(
    'Usuários podem inserir seu próprio perfil',
    'profiles',
    'public',
    'CREATE POLICY "Usuários podem inserir seu próprio perfil" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id)'
);

SELECT safe_create_policy(
    'Usuários podem atualizar seu próprio perfil',
    'profiles',
    'public',
    'CREATE POLICY "Usuários podem atualizar seu próprio perfil" ON public.profiles FOR UPDATE USING (auth.uid() = id)'
);

-- Políticas para incidents
SELECT safe_create_policy(
    'Incidentes visíveis para usuários autenticados',
    'incidents',
    'public',
    'CREATE POLICY "Incidentes visíveis para usuários autenticados" ON public.incidents FOR SELECT USING (auth.role() = ''authenticated'')'
);

SELECT safe_create_policy(
    'Usuários autenticados podem criar incidentes',
    'incidents',
    'public',
    'CREATE POLICY "Usuários autenticados podem criar incidentes" ON public.incidents FOR INSERT WITH CHECK (auth.role() = ''authenticated'')'
);

SELECT safe_create_policy(
    'Usuários autenticados podem atualizar incidentes',
    'incidents',
    'public',
    'CREATE POLICY "Usuários autenticados podem atualizar incidentes" ON public.incidents FOR UPDATE USING (auth.role() = ''authenticated'')'
);

-- Políticas para units
SELECT safe_create_policy(
    'Unidades visíveis para usuários autenticados',
    'units',
    'public',
    'CREATE POLICY "Unidades visíveis para usuários autenticados" ON public.units FOR SELECT USING (auth.role() = ''authenticated'')'
);

SELECT safe_create_policy(
    'Usuários autenticados podem atualizar unidades',
    'units',
    'public',
    'CREATE POLICY "Usuários autenticados podem atualizar unidades" ON public.units FOR UPDATE USING (auth.role() = ''authenticated'')'
);

-- 5. Inserir dados iniciais apenas se não existirem
INSERT INTO public.units (name, type, status)
SELECT 'ALPHA-10 (USA)', 'Advanced', 'LIVRE'
WHERE NOT EXISTS (SELECT 1 FROM public.units WHERE name = 'ALPHA-10 (USA)');

INSERT INTO public.units (name, type, status)
SELECT 'BRAVO-22 (USB)', 'Basic', 'OCUPADO'
WHERE NOT EXISTS (SELECT 1 FROM public.units WHERE name = 'BRAVO-22 (USB)');

INSERT INTO public.units (name, type, status)
SELECT 'ALPHA-02 (USA)', 'Advanced', 'LIVRE'
WHERE NOT EXISTS (SELECT 1 FROM public.units WHERE name = 'ALPHA-02 (USA)');

INSERT INTO public.units (name, type, status)
SELECT 'BRAVO-05 (USB)', 'Basic', 'OCUPADO'
WHERE NOT EXISTS (SELECT 1 FROM public.units WHERE name = 'BRAVO-05 (USB)');

-- 6. Mensagem de conclusão
DO $$
BEGIN
    RAISE NOTICE 'Migração concluída com sucesso! Todas as tabelas e políticas foram verificadas/criadas.';
END$$;