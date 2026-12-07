# KizinAI — _Manje pi byen !_

**KizinAI** est un assistant culinaire et budgétaire mobile bilingue (_Kreyòl Ayisyen_ / _Français_), conçu sur mesure pour les réalités quotidiennes des ménages en Haïti. Grâce à son architecture d'IA hybride, l'application accompagne chaque foyer dans la planification des repas, la gestion du garde-manger et la maîtrise du budget en gourdes (HTG), y compris sans connexion Internet.

---

## Démo en ligne

- **Télécharger l'APK Android (EAS) :** [https://expo.dev/accounts/samm1735/projects/kizin-ai/builds/0994ff0d-ce92-482b-8146-c5159e121f66](https://expo.dev/accounts/samm1735/projects/kizin-ai/builds/0994ff0d-ce92-482b-8146-c5159e121f66)

- **Guide utilisateur complet :** [docs.md](./docs.md)

---

## Le Problème & La Solution

### Le Problème

Au quotidien, les familles haïtiennes font face à la hausse constante du coût de la vie, à des prix de marché variables d'une zone à l'autre et à une connectivité mobile souvent instable. Les applications culinaires internationales ignorent les ingrédients locaux, les budgets en HTG, le _Kreyòl Ayisyen_ et les réalités pratiques de la cuisine locale.

### La Solution

KizinAI propose une application **hors ligne d'abord** (_offline-first_), pensée dès le départ pour le marché haïtien et ses unités de mesure authentiques : _ti mamit / petite marmite_, _« doum »_ calibrable selon son marché local, _gwo mamit / grande marmite_ et _vè / verre_. L'application adapte chaque recette, chaque routine alimentaire et chaque liste de courses au stock disponible à la maison, aux allergies, à l'équipement de cuisine et au budget journalier du foyer en HTG.

---

## Fonctionnalités Clés

- **Accueil & profil personnalisé :** choix immédiat de la langue (_Kreyòl Ayisyen_ / _Français_), objectif nutritionnel, taille du foyer, allergies et restrictions strictes, équipement de cuisine haïtien (_recho gaz_, _chabon_, _blender_, _fou_) et estimation des besoins caloriques journaliers.
- **Garde-manger intelligent :** suivi des quantités avec saisie directe et fractions naturelles, rappels de fraîcheur anti-gaspillage, création et édition complète d'ingrédients (nom, photo depuis la caméra ou la galerie, unité, prix local en HTG modifiable à tout moment).
- **IA Hybride à 3 niveaux :** cascade résiliente **Gemini en ligne → Gemma 3 embarqué sur l'appareil → Moteur déterministe local hors ligne** (`OfflineSmartComposer`), avec sélecteur de portée (_avec mon garde-manger_ ou _mode libre sans garde-manger_), affinage conversationnel et sauvegarde bilingue des recettes IA sans doublons.
- **Recettes guidées & minuteur système :** étapes détaillées avec sous-étapes claires pour débutants, minuteur intégré à alarme système (`expo-notifications`) fonctionnant écran verrouillé, déduction automatique des ingrédients du garde-manger en fin de cuisson et partage photo du plat préparé.
- **Planification par budget en HTG (3 à 7 jours) :** génération automatique de menus variés sans répétition le même jour, budget modifiable directement dans le Planning (total sur 3/7 jours ou par jour), barre de suivi du **coût réel à acheter** après déduction du garde-manger, alerte de dépassement en direct et **optimisation budgétaire en 1 clic** — avec historique et suivi budgétaire hebdomadaire en HTG.
- **Liste de courses intelligente :** calcul automatique des ingrédients manquants après déduction du stock, achat **à l'unité** ou **par paquet** personnalisable (ex. 12 ou 30 œufs), quantités lisibles (`¼`, `½`, `¾`, ou _Selon bezwen / Au besoin_ pour les essentiels), édition directe des prix, substitutions locales haïtiennes et transfert en un geste des achats vers le garde-manger.

---

## Outils, Modèles, API et Jeux de Données Utilisés

### Modèles d'IA

- **Google Gemini 3.5 Flash-Lite** (cloud, en ligne) pour la génération culinaire bilingue et l'affinage conversationnel.
- **Google Gemma 3 1B (`Q4_K_M` GGUF)** pour l'inférence locale embarquée sur l'appareil via `llama.rn`.
- **Moteur déterministe hybride (`OfflineSmartComposer`)** garantissant des propositions bilingues sûres face aux allergies et calibrées au budget, sans aucune dépendance réseau.

### API

- **Google Gemini API** (`generativelanguage.googleapis.com`) pour les appels IA en ligne.
- **Architecture découplée** prête pour une montée en charge cloud via **Supabase** et **Edge Functions**.

### Bibliothèques principales

- **Framework & langage :** React Native, Expo (SDK 58), Expo Router, TypeScript.
- **Interface & état :** NativeWind (Tailwind CSS), Zustand.
- **Stockage, localisation, système & IA embarquée :** `expo-sqlite`, `@react-native-async-storage/async-storage`, `expo-location`, `expo-notifications`, `expo-image-picker`, `expo-sharing`, `expo-file-system`, `expo-updates`, `llama.rn`.

### Jeux de données

- **World Food Programme (WFP / PAM) — Haiti Food Prices & Markets (2025–2026)** (`src/data/wfpMarketPrices.json`, mis à jour en août 2026) :
  - **70 marchés réels couvrant les 10 départements d'Haïti** (Ouest, Nord, Artibonite, Sud, Sud-Est, Centre, Grande'Anse, Nord-Est, Nord-Ouest, Nippes), avec prix médians régionaux et nationaux en HTG.
  - **Détection automatique et 100 % hors ligne du département** par coordonnées GPS via `expo-location` (avec sélection manuelle de secours et message d'information pour les utilisateurs hors d'Haïti).
- **Base locale structurée et curatée spécialement pour Haïti** (`src/data/ingredients.json`, `recipes.json`, `substitutions.json`, `demoSeed.json`) :
  - **25 recettes haïtiennes et économiques bilingues (`ht`/`fr`)** structurées avec étapes principales et sous-étapes détaillées.
  - **35+ ingrédients locaux** avec synonymes bilingues, allergènes, unités de marché haïtiennes et prix de référence en HTG.
  - **Table de substitutions locales** permettant de remplacer un ingrédient manquant ou trop cher par une alternative disponible localement.

---

## Architecture & Confidentialité

KizinAI repose sur une architecture modulaire à fournisseurs interchangeables (`DataRepository`, `AuthProvider`, `AIProvider`, `MediaResolver`) permettant de faire évoluer l'application d'un stockage 100 % local vers une synchronisation cloud sans modifier l'interface utilisateur.

_© KizinAI — Projet propriétaire. Tous droits réservés._
