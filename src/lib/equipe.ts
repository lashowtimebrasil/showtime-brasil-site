// Quem faz o Showtime Brasil (src/data/equipe.json): foto redonda e mini bio dos autores.
import equipe from '../data/equipe.json';

export interface Pessoa {
  nome: string;
  foto: string | null;
  bio: string | null;
  /** Times de cada um (o Lakers primeiro): escudo sem fundo em public/escudos/. */
  times?: { nome: string; escudo: string }[];
}

export const BIO_PADRAO = 'Integrante da diretoria do Showtime Brasil.';

export const pessoas: Pessoa[] = equipe.pessoas;

/** A pessoa que assina a matéria. "Showtime Brasil" (a marca) não tem bio: devolve null. */
export const pessoaDe = (autor: string): Pessoa | null => pessoas.find((p) => p.nome === autor) ?? null;

/** Iniciais para a bolinha enquanto a foto não chega: "Pedro Xerebeu" → "PX". */
export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
