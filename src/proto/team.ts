// Sample people of the prototype (fictional): where they are in the garage, how they look, and what their card shows.
import type { PersonLook } from './Person';

export type PersonId = 'toi' | 'lea' | 'karim' | 'ines';

export interface Member {
  id: PersonId;
  name: string;
  role: string;
  /** Short text of the bubble above the head */
  bubble: string;
  /** Position on the floor plan and facing direction (radians, 0 = towards +z) */
  x: number; z: number; yaw: number;
  pose: 'sit' | 'stand';
  /** Close-up camera: angle away from the facing direction, picked so that no wall or monitor is in the way */
  faceAngle: number;
  look: PersonLook;
  taskTitle: string; task: string; progress?: number; taskNote: string;
  energy?: number; morale?: number;
  skills: Array<[string, number]>;
  pay: string;
  actions: [string, string];
  desk?: { lines: number; extra: 'notes' | 'tablet' | 'pizza' };
}

export const TEAM: Member[] = [
  {
    id: 'toi', name: 'Toi', role: 'Fondateur · développeur', bubble: 'Toi · paiement 62 %', x: -1.3, z: -1.55, yaw: 0, pose: 'sit', faceAngle: 0.36,
    look: { skin: '#f6cfae', hair: '#5a3a22', hairKind: 'short', outfit: 'hoodie', top: '#3f6fe0', pants: '#3b4566', shoes: '#e8667a', mood: 'focus' },
    taskTitle: 'En cours', task: 'Paiement en ligne', progress: 62, taskNote: 'Encore 9 jours à ce rythme',
    energy: 58, morale: 81, skills: [['PHP', 4], ['Produit', 3], ['Vente', 2]], pay: 'Pas de salaire · 100 % des parts',
    actions: ['Changer de tâche', 'Faire une pause'], desk: { lines: 1, extra: 'notes' },
  },
  {
    id: 'lea', name: 'Léa Marchand', role: 'Développeuse web', bubble: 'Léa · accueil 35 %', x: 1.3, z: -1.45, yaw: 0, pose: 'sit', faceAngle: -0.32,
    look: { skin: '#f9d9c0', hair: '#c8472b', hairKind: 'long', outfit: 'tee', top: '#2fa67f', pants: '#4a3f6b', shoes: '#ffcf4a', mood: 'happy' },
    taskTitle: 'En cours', task: 'Page d’accueil', progress: 35, taskNote: 'Encore 6 jours à ce rythme',
    energy: 74, morale: 88, skills: [['HTML', 4], ['Design', 3], ['PHP', 2]], pay: '2 300 € par mois',
    actions: ['Changer de tâche', 'Voir la fiche'], desk: { lines: 4, extra: 'tablet' },
  },
  {
    id: 'karim', name: 'Karim Benali', role: 'Développeur', bubble: 'Karim · bugs 3 sur 7', x: -1.95, z: 0.85, yaw: -Math.PI / 2, pose: 'sit', faceAngle: 1.3,
    look: { skin: '#c48a5c', hair: '#231a17', hairKind: 'beard', outfit: 'shirt', top: '#e8872e', pants: '#3d3a4a', shoes: '#3f6fe0', mood: 'happy', glasses: true },
    taskTitle: 'En cours', task: 'Correction de bugs', progress: 43, taskNote: '3 bugs corrigés sur 7',
    energy: 46, morale: 69, skills: [['Bases de données', 4], ['PHP', 3], ['Réseau', 2]], pay: '2 500 € par mois',
    actions: ['Changer de tâche', 'Voir la fiche'], desk: { lines: 8, extra: 'pizza' },
  },
  {
    id: 'ines', name: 'Inès Morel', role: 'Candidate · designer', bubble: 'Inès · candidate', x: 2.22, z: 0.62, yaw: 0.9, pose: 'stand', faceAngle: 0.1,
    look: { skin: '#e3b08a', hair: '#2d2233', hairKind: 'bun', outfit: 'shirt', top: '#f2a7c0', pants: '#33405e', shoes: '#8e7be8', mood: 'wow' },
    taskTitle: 'Aujourd’hui', task: 'Entretien à 15 h', taskNote: 'Elle attend près de la machine à café',
    skills: [['Design', 4], ['HTML', 3], ['Flash', 3]], pay: 'Demande 2 100 € par mois',
    actions: ['Faire l’entretien', 'Refuser'],
  },
];

/** The free desk waiting for a hire */
export const FREE_SEAT = { x: 1.75, z: 1.1, yaw: 0 };
