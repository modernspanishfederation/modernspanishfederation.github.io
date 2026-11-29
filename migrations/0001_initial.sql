CREATE TABLE clubs (
  id TEXT PRIMARY KEY,
  standing_id TEXT NOT NULL CHECK (standing_id IN ('la-liga', 'hypermotion')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  short TEXT NOT NULL,
  logo TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  accent TEXT NOT NULL DEFAULT '#f50000',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (standing_id, name)
);

CREATE TABLE fixtures (
  id TEXT PRIMARY KEY,
  standing_id TEXT NOT NULL CHECK (standing_id IN ('la-liga', 'hypermotion')),
  home_club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE RESTRICT,
  away_club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE RESTRICT,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed')),
  home_goals INTEGER,
  away_goals INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (home_club_id <> away_club_id),
  CHECK (
    (status = 'scheduled' AND home_goals IS NULL AND away_goals IS NULL)
    OR
    (status = 'completed' AND home_goals IS NOT NULL AND away_goals IS NOT NULL
      AND home_goals >= 0 AND away_goals >= 0)
  )
);

CREATE INDEX fixtures_by_standing_date ON fixtures (standing_id, scheduled_at);
CREATE INDEX fixtures_by_home_club ON fixtures (home_club_id);
CREATE INDEX fixtures_by_away_club ON fixtures (away_club_id);

INSERT INTO clubs (id, standing_id, sort_order, name, short, logo, location, accent) VALUES
  ('athletic', 'la-liga', 1, 'Athletic Club', 'AC', 'spain_athletic-club_3000x3000.football-logos.cc.png', '', '#eeeeee'),
  ('atletico', 'la-liga', 2, 'Atletico Madrid', 'ATM', 'spain_atletico-madrid_3000x3000.football-logos.cc.png', 'Madrid', '#d51b30'),
  ('barcelona', 'la-liga', 3, 'Barcelona', 'FCB', 'spain_barcelona_3000x3000.football-logos.cc.png', 'Catalonia', '#234184'),
  ('betis', 'la-liga', 4, 'Real Betis', 'BET', 'spain_real-betis_3000x3000.football-logos.cc.png', 'Seville', '#35b95a'),
  ('realmadrid', 'la-liga', 5, 'Real Madrid', 'RMA', 'spain_real-madrid_3000x3000.football-logos.cc.png', 'Madrid', '#eeeeee'),
  ('sevilla', 'la-liga', 6, 'Sevilla', 'SEV', 'spain_sevilla_3000x3000.football-logos.cc.png', 'Seville', '#d51b30'),
  ('valencia', 'la-liga', 7, 'Valencia', 'VCF', 'spain_valencia_3000x3000.football-logos.cc.png', 'Valencia', '#e5aa28'),
  ('villarreal', 'la-liga', 8, 'Villareal', 'VIL', 'spain_villarreal_3000x3000.football-logos.cc.png', 'Castellón', '#e4c42a'),
  ('almeria', 'hypermotion', 1, 'UD Almería', 'ALM', 'spain_almeria_3000x3000.football-logos.cc.png', 'Almería', '#d71920'),
  ('burgos', 'hypermotion', 2, 'Burgos CF', 'BUR', 'spain_burgos_3000x3000.football-logos.cc.png', 'Burgos', '#84202b'),
  ('castellon', 'hypermotion', 3, 'CD Castellón', 'CAS', 'spain_castellon_3000x3000.football-logos.cc.png', 'Castellón', '#eeeeee'),
  ('eibar', 'hypermotion', 4, 'SD Eibar', 'EIB', 'spain_eibar_3000x3000.football-logos.cc.png', 'Eibar', '#d51b30'),
  ('girona', 'hypermotion', 5, 'Girona FC', 'GIR', 'spain_girona_3000x3000.football-logos.cc.png', 'Girona', '#d71920'),
  ('granada', 'hypermotion', 6, 'Granada CF', 'GRA', 'spain_granada_3000x3000.football-logos.cc.png', 'Granada', '#d51b30'),
  ('mallorca', 'hypermotion', 7, 'RCD Mallorca', 'MAL', 'spain_mallorca_3000x3000.football-logos.cc.png', 'Palma', '#d51b30'),
  ('sportinggijon', 'hypermotion', 8, 'Sporting Gijón', 'SPO', 'spain_sporting-gijon_3000x3000.football-logos.cc.png', 'Gijón', '#d51b30');
