# KizinAI — *Manje pi byen !*

**KizinAI** est un assistant culinaire et budgétaire mobile bilingue (*Kreyòl Ayisyen* / *Français*), conçu sur mesure pour les réalités quotidiennes des ménages en Haïti. Grâce à son architecture d'IA hybride, l'application accompagne chaque foyer dans la planification des repas, la gestion du garde-manger et la maîtrise du budget en gourdes (HTG), y compris sans connexion Internet.

---

## Démo en ligne

- **Télécharger l'APK Android (EAS) :** `[Insérer le lien APK Expo/EAS ici]`
- **Vidéo de démonstration (2 min) :** `[Insérer le lien vidéo YouTube/Drive ici]`
- **Guide utilisateur complet :** [docs.md](./docs.md)

---

## Le Problème & La Solution

### Le Problème
Au quotidien, les familles haïtiennes font face à la hausse constante du coût de la vie, à des prix de marché variables d'une zone à l'autre et à une connectivité mobile souvent instable. Les applications culinaires internationales ignorent les ingrédients locaux, les budgets en HTG, le *Kreyòl Ayisyen* et les réalités pratiques de la cuisine locale.

### La Solution
KizinAI propose une application **hors ligne d'abord** (*offline-first*), pensée dès le départ pour le marché haïtien et ses unités de mesure authentiques : *ti mamit / petite marmite*, *« doum »* calibrable selon son marché local, *gwo mamit / grande marmite* et *vè / verre*. L'application adapte chaque recette, chaque routine alimentaire et chaque liste de courses au stock disponible à la maison, aux allergies, à l'équipement de cuisine et au budget journalier du foyer en HTG.

---

## Fonctionnalités Clés

- **Accueil & profil personnalisé :** choix immédiat de la langue (*Kreyòl Ayisyen* / *Français*), objectif nutritionnel, taille du foyer, allergies et restrictions strictes, équipement de cuisine haïtien (*recho gaz*, *chabon*, *blender*, *fou*) et estimation des besoins caloriques journaliers.
- **Garde-manger intelligent :** suivi des quantités avec saisie directe et fractions naturelles, rappels de fraîcheur anti-gaspillage, création et édition complète d'ingrédients (nom, photo depuis la caméra ou la galerie, unité, prix local en HTG modifiable à tout moment).
- **IA Hybride à 3 niveaux :** cascade résiliente **Gemini en ligne → Gemma 3 embarqué sur l'appareil → Moteur déterministe local hors ligne** (`OfflineSmartComposer`), avec sélecteur de portée (*avec mon garde-manger* ou *mode libre sans garde-manger*), affinage conversationnel et sauvegarde bilingue des recettes IA sans doublons.
- **Recettes guidées & minuteur système :** étapes détaillées avec sous-étapes claires pour débutants, minuteur intégré à alarme système (`expo-notifications`) fonctionnant écran verrouillé, déduction automatique des ingrédients du garde-manger en fin de cuisson et partage photo du plat préparé.
- **Routine alimentaire 3 à 7 jours & budget :** génération automatique de menus équilibrés sans répétition le même jour, échange rapide d'un repas, historique des plats cuisinés et suivi budgétaire hebdomadaire en HTG.
- **Liste de courses intelligente :** calcul automatique des ingrédients manquants après déduction du stock, achat **à l'unité** ou **par paquet** personnalisable (ex. 12 ou 30 œufs), quantités lisibles (`¼`, `½`, `¾`, ou *Selon bezwen / Au besoin* pour les essentiels), édition directe des prix, substitutions locales haïtiennes et transfert en un geste des achats vers le garde-manger.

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
- **Stockage, système & IA embarquée :** `expo-sqlite`, `@react-native-async-storage/async-storage`, `expo-notifications`, `expo-image-picker`, `expo-sharing`, `expo-file-system`, `expo-updates`, `llama.rn`.

### Jeux de données
- **Base locale structurée et curatée spécialement pour Haïti** (`src/data/ingredients.json`, `recipes.json`, `substitutions.json`, `demoSeed.json`) :
  - **25 recettes haïtiennes et économiques bilingues (`ht`/`fr`)** structurées avec étapes principales et sous-étapes détaillées.
  - **35+ ingrédients locaux** avec synonymes bilingues, allergènes, unités de marché haïtiennes et prix de référence en HTG.
  - **Table de substitutions locales** permettant de remplacer un ingrédient manquant ou trop cher par une alternative disponible localement.

---

## Architecture & Confidentialité

KizinAI repose sur une architecture modulaire à fournisseurs interchangeables (`DataRepository`, `AuthProvider`, `AIProvider`, `MediaResolver`) permettant de faire évoluer l'application d'un stockage 100 % local vers une synchronisation cloud sans modifier l'interface utilisateur.

*© KizinAI — Projet propriétaire. Tous droits réservés.*
