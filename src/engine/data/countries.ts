// The five playable countries: salary and rent indexes (France = 1), internet users by year (millions),
// regions with their cost index and access to investors, and names typical of each country.
// Money is in euros everywhere (Swiss, Canadian and US amounts are converted).
import type { CountryDef } from '../core/types';

const FR_FIRST = [
  'Léa', 'Karim', 'Inès', 'Hugo', 'Camille', 'Thomas', 'Sarah', 'Julien', 'Nadia', 'Maxime', 'Chloé', 'Mehdi', 'Emma', 'Lucas', 'Yasmine', 'Antoine', 'Manon', 'Romain', 'Sofia', 'Nicolas',
  'Sébastien', 'Stéphanie', 'Nathalie', 'Christophe', 'Sandrine', 'Frédéric', 'Aurélie', 'David', 'Céline', 'Olivier', 'Virginie', 'Mathieu', 'Élodie', 'Guillaume', 'Audrey', 'Vincent',
  'Laure', 'Damien', 'Karine', 'Jérôme', 'Samia', 'Rachid', 'Fatou', 'Mamadou', 'Linh', 'Kevin', 'Marion', 'Pierre', 'Claire', 'Alexandre', 'Amandine', 'Benoît', 'Isabelle', 'Yann',
  'Gwenaëlle', 'Loïc', 'Anaïs', 'Farid', 'Leïla', 'Cédric', 'Émilie', 'Florian', 'Pauline', 'Jean-Baptiste', 'Marie', 'Paul', 'Sonia', 'Bruno', 'Hélène', 'Malik',
];
const FR_LAST = [
  'Marchand', 'Benali', 'Morel', 'Petit', 'Durand', 'Lefèvre', 'Garcia', 'Bernard', 'Moreau', 'Haddad', 'Fontaine', 'Roux', 'Nguyen', 'Girard', 'Mercier', 'Blanc', 'Chevalier', 'Diallo', 'Lambert', 'Rousseau',
  'Martin', 'Dubois', 'Laurent', 'Simon', 'Michel', 'Leroy', 'Bertrand', 'Faure', 'André', 'Gauthier', 'Perrin', 'Robin', 'Clément', 'Henry', 'Masson', 'Le Gall', 'Le Goff', 'Bouvier', 'Brunet',
  'Picard', 'Lopez', 'Fernandes', 'Da Silva', 'Martinez', 'Mansouri', 'Cherif', 'Traoré', 'Koné', 'Tran', 'Pham', 'Meyer', 'Schmitt', 'Muller', 'Weber', 'Guérin', 'Baron', 'Colin', 'Arnaud',
  'Carpentier', 'Leclerc', 'Boyer', 'Renaud', 'Barbier', 'Giraud', 'Aubert', 'Benoît', 'Ouali', 'Kaya', 'Rivière', 'Lemoine',
];

export const COUNTRIES: CountryDef[] = [
  {
    id: 'fr',
    continent: 'Europe',
    name: 'France',
    code: 'FR',
    savings: 40000,
    salaryIndex: 1,
    rentIndex: 1,
    internetUsers: [[2000, 8.5], [2001, 11], [2002, 15], [2003, 19], [2004, 23], [2006, 29], [2010, 40], [2015, 48], [2025, 55]],
    regions: [
      { id: 'idf', name: 'Île-de-France', costIndex: 1.25, investors: 0.9 },
      { id: 'ara', name: 'Rhône-Alpes', costIndex: 1, investors: 0.5 },
      { id: 'paca', name: 'Provence-Alpes-Côte d’Azur', costIndex: 1, investors: 0.35 },
      { id: 'mp', name: 'Midi-Pyrénées', costIndex: 0.95, investors: 0.3 },
      { id: 'npdc', name: 'Nord-Pas-de-Calais', costIndex: 0.92, investors: 0.3 },
      { id: 'aquitaine', name: 'Aquitaine', costIndex: 0.95, investors: 0.25 },
      { id: 'bretagne', name: 'Bretagne', costIndex: 0.92, investors: 0.25 },
      { id: 'pdl', name: 'Pays de la Loire', costIndex: 0.93, investors: 0.25 },
      { id: 'alsace', name: 'Alsace', costIndex: 0.97, investors: 0.25 },
    ],
    names: { first: FR_FIRST, last: FR_LAST },
  },
  {
    id: 'be',
    continent: 'Europe',
    name: 'Belgique',
    code: 'BE',
    savings: 40000,
    salaryIndex: 1.05,
    rentIndex: 0.9,
    internetUsers: [[2000, 3], [2001, 3.4], [2002, 4.6], [2003, 5], [2004, 5.5], [2006, 6], [2010, 7.7], [2015, 9], [2020, 10.2], [2025, 10.9]],
    regions: [
      { id: 'bxl', name: 'Bruxelles-Capitale', costIndex: 1.1, investors: 0.7 },
      { id: 'flandre', name: 'Flandre', costIndex: 1, investors: 0.55 },
      { id: 'wallonie', name: 'Wallonie', costIndex: 0.9, investors: 0.35 },
    ],
    names: {
      first: [
        'Pieter', 'Jan', 'Wouter', 'Bart', 'Koen', 'Sofie', 'An', 'Els', 'Lien', 'Tom', 'Jeroen', 'Annelies', 'Kristof', 'Stijn', 'Nele', 'Lotte', 'Maxime', 'Julie', 'Laurent', 'Sophie',
        'Gauthier', 'Aurélie', 'Cédric', 'Céline', 'Arnaud', 'Delphine', 'Benoît', 'Valérie', 'Geoffrey', 'Charlotte', 'François', 'Anne-Sophie', 'Mohamed', 'Fatima', 'Youssef', 'Samira', 'Elif', 'Emre',
      ],
      last: [
        'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Mertens', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Dubois', 'Lambert', 'Dupont', 'Martin', 'Lejeune', 'Leroy', 'Renard', 'Hermans',
        'Van den Broeck', 'De Clercq', 'Vermeulen', 'Delvaux', 'Collignon', 'Lemaire', 'Gilson', 'Wauters', 'Michiels', 'El Amrani', 'Benali', 'Yilmaz', 'Demir', 'Simon', 'Vandenberghe', 'Pirotte', 'Lacroix',
      ],
    },
  },
  {
    id: 'ch',
    continent: 'Europe',
    name: 'Suisse',
    code: 'CH',
    savings: 65000,
    salaryIndex: 1.7,
    rentIndex: 1.6,
    internetUsers: [[2000, 3.4], [2001, 4], [2002, 4.5], [2004, 5], [2006, 5.5], [2010, 6.5], [2015, 7.4], [2020, 8.1], [2025, 8.6]],
    regions: [
      { id: 'zh', name: 'Zurich', costIndex: 1.1, investors: 0.85 },
      { id: 'lemanique', name: 'Arc lémanique (Genève, Vaud)', costIndex: 1.1, investors: 0.7 },
      { id: 'bale', name: 'Bâle', costIndex: 1.05, investors: 0.5 },
      { id: 'berne', name: 'Berne', costIndex: 0.95, investors: 0.35 },
      { id: 'tessin', name: 'Tessin', costIndex: 0.9, investors: 0.2 },
    ],
    names: {
      first: [
        'Lukas', 'Daniel', 'Andreas', 'Stefan', 'Martin', 'Thomas', 'Simon', 'Reto', 'Urs', 'Beat', 'Nicole', 'Sandra', 'Monika', 'Barbara', 'Andrea', 'Corinne', 'Sabine', 'Manuela', 'Fabienne',
        'Patrick', 'Christophe', 'Olivier', 'Nicolas', 'Valérie', 'Sophie', 'Laurent', 'Giulia', 'Marco', 'Luca', 'Alessandro', 'Chiara', 'Francesca', 'Mirjam', 'Jonas', 'Laura', 'Lea', 'Dragan', 'Arben',
      ],
      last: [
        'Müller', 'Meier', 'Schmid', 'Keller', 'Weber', 'Huber', 'Schneider', 'Meyer', 'Steiner', 'Fischer', 'Gerber', 'Brunner', 'Baumann', 'Frei', 'Zimmermann', 'Moser', 'Widmer', 'Wyss', 'Graf',
        'Roth', 'Favre', 'Rochat', 'Bonvin', 'Perret', 'Dufour', 'Monnier', 'Rey', 'Bianchi', 'Rossi', 'Ferrari', 'Bernasconi', 'Lombardi', 'Marti', 'Bühler', 'Hofmann', 'Krasniqi', 'Jovanović',
      ],
    },
  },
  {
    id: 'ca',
    continent: 'Amériques',
    name: 'Canada',
    code: 'CA',
    savings: 40000,
    salaryIndex: 0.95,
    rentIndex: 0.8,
    internetUsers: [[2000, 15.7], [2001, 19], [2002, 19.5], [2004, 21], [2006, 23], [2010, 27], [2015, 32], [2020, 35], [2025, 37.5]],
    regions: [
      { id: 'qc', name: 'Québec (Montréal)', costIndex: 0.9, investors: 0.5 },
      { id: 'on', name: 'Ontario (Toronto)', costIndex: 1.05, investors: 0.7 },
      { id: 'bc', name: 'Colombie-Britannique (Vancouver)', costIndex: 1.05, investors: 0.55 },
      { id: 'ab', name: 'Alberta (Calgary)', costIndex: 1, investors: 0.35 },
    ],
    names: {
      first: [
        'Jean-François', 'Marc-André', 'Mathieu', 'Simon', 'Alexandre', 'Maxime', 'Catherine', 'Geneviève', 'Isabelle', 'Marie-Ève', 'Mélanie', 'Julie', 'Stéphanie', 'Annie', 'Patrick', 'Éric',
        'Sébastien', 'Félix', 'Gabriel', 'Émilie', 'Justin', 'Ryan', 'Michael', 'Jennifer', 'Jessica', 'Sarah', 'Matthew', 'Tyler', 'Megan', 'Ashley', 'Raj', 'Priya', 'Wei', 'Mei', 'Hassan', 'Amira',
      ],
      last: [
        'Tremblay', 'Gagnon', 'Roy', 'Côté', 'Bouchard', 'Gauthier', 'Morin', 'Lavoie', 'Fortin', 'Gagné', 'Ouellet', 'Pelletier', 'Bélanger', 'Lévesque', 'Bergeron', 'Leblanc', 'Paquette', 'Girard',
        'Simard', 'Boucher', 'Smith', 'Brown', 'Wilson', 'MacDonald', 'Campbell', 'Taylor', 'Anderson', 'Thompson', 'Martin', 'Chen', 'Wong', 'Li', 'Singh', 'Patel', 'Nguyen', 'Kowalski',
      ],
    },
  },
  {
    id: 'us',
    continent: 'Amériques',
    name: 'États-Unis',
    code: 'US',
    savings: 45000,
    salaryIndex: 1.45,
    rentIndex: 1.2,
    internetUsers: [[2000, 122], [2001, 140], [2002, 165], [2004, 190], [2006, 205], [2010, 222], [2015, 240], [2020, 295], [2025, 315]],
    regions: [
      { id: 'bay', name: 'Baie de San Francisco', costIndex: 1.4, investors: 1 },
      { id: 'ny', name: 'New York', costIndex: 1.3, investors: 0.85 },
      { id: 'boston', name: 'Boston', costIndex: 1.2, investors: 0.75 },
      { id: 'seattle', name: 'Seattle', costIndex: 1.1, investors: 0.55 },
      { id: 'austin', name: 'Austin (Texas)', costIndex: 0.95, investors: 0.45 },
      { id: 'chicago', name: 'Chicago', costIndex: 1, investors: 0.4 },
    ],
    names: {
      first: [
        'Michael', 'Jennifer', 'Christopher', 'Jessica', 'Matthew', 'Ashley', 'Joshua', 'Amanda', 'David', 'Sarah', 'Daniel', 'Stephanie', 'James', 'Nicole', 'Robert', 'Melissa', 'John',
        'Elizabeth', 'Ryan', 'Megan', 'Brian', 'Lauren', 'Kevin', 'Rachel', 'Jason', 'Emily', 'Carlos', 'Maria', 'José', 'Ana', 'Jamal', 'Keisha', 'DeShawn', 'Tiffany', 'Wei', 'Priya', 'Rahul', 'Hannah', 'Tyler',
      ],
      last: [
        'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Garcia', 'Rodriguez', 'Wilson', 'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Hernandez', 'Moore', 'Martin', 'Jackson',
        'Thompson', 'White', 'Lopez', 'Lee', 'Gonzalez', 'Harris', 'Clark', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'Chen', 'Patel', 'Kim', 'Nguyen', 'O’Brien', 'Sullivan', 'Murphy', 'Cohen', 'Washington',
      ],
    },
  },
];

/** default names (GameData.names): the French lists, the game being in French first */
export const DEFAULT_NAMES = { first: FR_FIRST, last: FR_LAST };
