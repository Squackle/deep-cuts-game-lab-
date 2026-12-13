// Roster and balance for Mana Legends. The Pages Functions bundler on this project cannot import JSON.
export default {
  "rulesVersion": "mana-legends-2.0.0-arena",
  "balance": {
    "hpPerToughness": 60,
    "atkPerPower": 8,
    "starScale": [
      1,
      1.8,
      3.2
    ],
    "baseInterval": 8,
    "intervalWeight": 0.4,
    "minInterval": 3,
    "maxInterval": 12,
    "vigilanceShield": 6,
    "deathtouchThreshold": 0.3,
    "maxTicks": 420,
    "walkStep": 4,
    "hasteStep": 3,
    "flyStep": 2
  },
  "economy": {
    "startBonus": 5,
    "incomeBase": 2,
    "incomePerRound": 1,
    "winBonus": 1,
    "startHealth": 40,
    "startLevel": 2,
    "startXp": 0,
    "roundsToWin": 8,
    "rerollCost": 2,
    "xpBuyCost": 4,
    "xpBuyAmount": 4,
    "interestStep": 10,
    "interestMax": 2,
    "shopSize": 5,
    "benchSize": 8,
    "cols": 4,
    "rows": 4,
    "xpPerRound": 2,
    "levelUps": [
      {
        "level": 2,
        "xp": 0,
        "cap": 3
      },
      {
        "level": 3,
        "xp": 2,
        "cap": 4
      },
      {
        "level": 4,
        "xp": 6,
        "cap": 5
      },
      {
        "level": 5,
        "xp": 12,
        "cap": 6
      },
      {
        "level": 6,
        "xp": 20,
        "cap": 7
      },
      {
        "level": 7,
        "xp": 30,
        "cap": 8
      }
    ],
    "shopOdds": {
      "2": [
        70,
        25,
        5,
        0,
        0
      ],
      "3": [
        55,
        30,
        15,
        0,
        0
      ],
      "4": [
        40,
        30,
        20,
        10,
        0
      ],
      "5": [
        25,
        30,
        25,
        15,
        5
      ],
      "6": [
        16,
        24,
        30,
        20,
        10
      ],
      "7": [
        10,
        15,
        25,
        30,
        20
      ]
    },
    "poolSize": {
      "1": 15,
      "2": 12,
      "3": 9,
      "4": 6,
      "5": 4
    }
  },
  "traits": {
    "W": {
      "name": "White",
      "flavor": "Shields",
      "thresholds": [
        {
          "count": 2,
          "shield": 12,
          "label": "Shield 12"
        },
        {
          "count": 4,
          "shield": 28,
          "label": "Shield 28"
        },
        {
          "count": 6,
          "shield": 48,
          "label": "Shield 48"
        }
      ]
    },
    "U": {
      "name": "Blue",
      "flavor": "Ability speed",
      "thresholds": [
        {
          "count": 2,
          "abilityHaste": 0.15,
          "label": "Abilities 15% sooner"
        },
        {
          "count": 4,
          "abilityHaste": 0.3,
          "label": "Abilities 30% sooner"
        },
        {
          "count": 6,
          "abilityHaste": 0.45,
          "label": "Abilities 45% sooner"
        }
      ]
    },
    "B": {
      "name": "Black",
      "flavor": "Lifesteal and execute",
      "thresholds": [
        {
          "count": 2,
          "lifesteal": 0.15,
          "label": "Lifesteal 15%"
        },
        {
          "count": 4,
          "lifesteal": 0.3,
          "label": "Lifesteal 30%"
        },
        {
          "count": 6,
          "lifesteal": 0.3,
          "execute": 0.2,
          "label": "Lifesteal 30% and execute below 20%"
        }
      ]
    },
    "R": {
      "name": "Red",
      "flavor": "Attack speed and damage",
      "thresholds": [
        {
          "count": 2,
          "attackSpeed": 0.15,
          "label": "Attack speed +15%"
        },
        {
          "count": 4,
          "attackSpeed": 0.3,
          "label": "Attack speed +30%"
        },
        {
          "count": 6,
          "attackSpeed": 0.3,
          "damage": 0.2,
          "label": "Attack speed +30% and damage +20%"
        }
      ]
    },
    "G": {
      "name": "Green",
      "flavor": "Health",
      "thresholds": [
        {
          "count": 2,
          "health": 0.12,
          "label": "+12% health"
        },
        {
          "count": 4,
          "health": 0.28,
          "label": "+28% health"
        },
        {
          "count": 6,
          "health": 0.5,
          "label": "+50% health"
        }
      ]
    }
  },
  "units": [
    {
      "id": "healers-hawk",
      "name": "Healer's Hawk",
      "scryfallId": "069cfaa5-bba4-4503-b54e-b98fa9f0a0fc",
      "typeLine": "Creature \u2014 Bird",
      "colors": [
        "W"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying",
        "lifelink"
      ],
      "ability": {
        "kind": "none",
        "text": "Flying and lifelink. It strikes the back line and heals."
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/6/069cfaa5-bba4-4503-b54e-b98fa9f0a0fc.jpg?1787563133"
    },
    {
      "id": "siren-stormtamer",
      "name": "Siren Stormtamer",
      "scryfallId": "073c301e-5bb6-49fa-bf61-2f662030540f",
      "typeLine": "Creature \u2014 Siren Pirate Wizard",
      "colors": [
        "U"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_shield",
        "amount": 8,
        "target": "weakest",
        "cooldown": 14,
        "text": "Flies, and shields an ally from a spell."
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/7/073c301e-5bb6-49fa-bf61-2f662030540f.jpg?1783913883"
    },
    {
      "id": "typhoid-rats",
      "name": "Typhoid Rats",
      "scryfallId": "6c37f680-770b-4d0e-8bf7-44ba3449d419",
      "typeLine": "Creature \u2014 Rat",
      "colors": [
        "B"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "deathtouch"
      ],
      "ability": {
        "kind": "none",
        "text": "Deathtouch. A wounded creature is destroyed."
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/c/6c37f680-770b-4d0e-8bf7-44ba3449d419.jpg?1783908707"
    },
    {
      "id": "goblin-guide",
      "name": "Goblin Guide",
      "scryfallId": "3c0f5411-1940-410f-96ce-6f92513f753a",
      "typeLine": "Creature \u2014 Goblin Scout",
      "colors": [
        "R"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "none",
        "text": "Haste. It attacks the front line immediately."
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/c/3c0f5411-1940-410f-96ce-6f92513f753a.jpg?1783930165"
    },
    {
      "id": "llanowar-elves",
      "name": "Llanowar Elves",
      "scryfallId": "6a0b230b-d391-4998-a3f7-7b158a0ec2cd",
      "typeLine": "Creature \u2014 Elf Druid",
      "colors": [
        "G"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "enter_haste",
        "amount": 1,
        "text": "Adds mana, so allies attack sooner."
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/a/6a0b230b-d391-4998-a3f7-7b158a0ec2cd.jpg?1783909057"
    },
    {
      "id": "adanto-vanguard",
      "name": "Adanto Vanguard",
      "scryfallId": "21c950d7-b4f6-4902-8c9a-98f2933f9fa5",
      "typeLine": "Creature \u2014 Vampire Soldier",
      "colors": [
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "survive_once",
        "text": "Becomes indestructible the first time it would be destroyed."
      },
      "art": "https://cards.scryfall.io/art_crop/front/2/1/21c950d7-b4f6-4902-8c9a-98f2933f9fa5.jpg?1783935808"
    },
    {
      "id": "child-of-night",
      "name": "Child of Night",
      "scryfallId": "3887af00-a87d-4396-b82b-38b88c084e8e",
      "typeLine": "Creature \u2014 Vampire",
      "colors": [
        "B"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [
        "lifelink"
      ],
      "ability": {
        "kind": "none",
        "text": "Lifelink. Damage dealt becomes life."
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/8/3887af00-a87d-4396-b82b-38b88c084e8e.jpg?1783930429"
    },
    {
      "id": "viashino-pyromancer",
      "name": "Viashino Pyromancer",
      "scryfallId": "9f52ada2-cabc-46a3-99df-271833a86909",
      "typeLine": "Creature \u2014 Lizard Wizard",
      "colors": [
        "R"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 2,
        "target": "weakest",
        "cooldown": 12,
        "text": "Deals damage to the weakest enemy as it enters."
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/f/9f52ada2-cabc-46a3-99df-271833a86909.jpg?1783908920"
    },
    {
      "id": "runeclaw-bear",
      "name": "Runeclaw Bear",
      "scryfallId": "d1995238-79cc-4381-9595-71ef11ea1e36",
      "typeLine": "Creature \u2014 Bear",
      "colors": [
        "G"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "none",
        "text": "A plain and sturdy bear."
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/1/d1995238-79cc-4381-9595-71ef11ea1e36.jpg?1783939162"
    },
    {
      "id": "qasali-pridemage",
      "name": "Qasali Pridemage",
      "scryfallId": "a103646d-b363-4896-a48f-0527d746587e",
      "typeLine": "Creature \u2014 Cat Wizard",
      "colors": [
        "G",
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "exalted",
        "amount": 4,
        "text": "Exalted when it fights alone, and it strips a shield."
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/1/a103646d-b363-4896-a48f-0527d746587e.jpg?1783921808"
    },
    {
      "id": "ice-fang-coatl",
      "name": "Ice-Fang Coatl",
      "scryfallId": "6a55cfed-e76c-4ade-ac78-a546e05fe8da",
      "typeLine": "Snow Creature \u2014 Snake",
      "colors": [
        "G",
        "U"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_haste",
        "amount": 1,
        "text": "Flying. It draws a card and quickens allies."
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/a/6a55cfed-e76c-4ade-ac78-a546e05fe8da.jpg?1783933081"
    },
    {
      "id": "phantom-warrior",
      "name": "Phantom Warrior",
      "scryfallId": "11cbdf06-f6b5-4bd8-80bf-6d7e57649684",
      "typeLine": "Creature \u2014 Illusion Warrior",
      "colors": [
        "U"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "unblockable"
      ],
      "ability": {
        "kind": "none",
        "text": "Can't be blocked. It strikes the back line."
      },
      "art": "https://cards.scryfall.io/art_crop/front/1/1/11cbdf06-f6b5-4bd8-80bf-6d7e57649684.jpg?1783932908"
    },
    {
      "id": "banisher-priest",
      "name": "Banisher Priest",
      "scryfallId": "df4615ca-f536-461c-b5a9-156f929d64ca",
      "typeLine": "Creature \u2014 Human Cleric",
      "colors": [
        "W"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 8,
        "target": "front",
        "cooldown": 18,
        "text": "Exiles a front-line creature for a short time."
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/f/df4615ca-f536-461c-b5a9-156f929d64ca.jpg?1783908817"
    },
    {
      "id": "aether-adept",
      "name": "Aether Adept",
      "scryfallId": "1640b76d-15d6-4b08-a34b-c5432259d570",
      "typeLine": "Creature \u2014 Human Wizard",
      "colors": [
        "U"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 6,
        "target": "weakest",
        "cooldown": 16,
        "text": "Returns a creature to hand for a few moments."
      },
      "art": "https://cards.scryfall.io/art_crop/front/1/6/1640b76d-15d6-4b08-a34b-c5432259d570.jpg?1783939498"
    },
    {
      "id": "vampire-nighthawk",
      "name": "Vampire Nighthawk",
      "scryfallId": "7aff07f9-9528-4149-9af0-f4e3c66c9dc5",
      "typeLine": "Creature \u2014 Vampire Shaman",
      "colors": [
        "B"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 3,
      "keywords": [
        "flying",
        "deathtouch",
        "lifelink"
      ],
      "ability": {
        "kind": "none",
        "text": "Flying, deathtouch, and lifelink."
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/a/7aff07f9-9528-4149-9af0-f4e3c66c9dc5.jpg?1787562825"
    },
    {
      "id": "guttersnipe",
      "name": "Guttersnipe",
      "scryfallId": "f6bb1ffc-2251-4655-b8f9-4c8047dd5d5f",
      "typeLine": "Creature \u2014 Goblin Shaman",
      "colors": [
        "R"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 2,
        "target": "all",
        "cooldown": 15,
        "text": "Deals 2 damage to each enemy."
      },
      "art": "https://cards.scryfall.io/art_crop/front/f/6/f6bb1ffc-2251-4655-b8f9-4c8047dd5d5f.jpg?1785497556"
    },
    {
      "id": "centaur-courser",
      "name": "Centaur Courser",
      "scryfallId": "e8b67ee8-3189-4426-8b1a-b540267768fd",
      "typeLine": "Creature \u2014 Centaur Warrior",
      "colors": [
        "G"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 3,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "none",
        "text": "A solid front-line body."
      },
      "art": "https://cards.scryfall.io/art_crop/front/e/8/e8b67ee8-3189-4426-8b1a-b540267768fd.jpg?1783932966"
    },
    {
      "id": "mayhem-devil",
      "name": "Mayhem Devil",
      "scryfallId": "674f3a8a-4552-4289-b92a-06ce158f115c",
      "typeLine": "Creature \u2014 Devil",
      "colors": [
        "B",
        "R"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 3,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "on_death_ping",
        "amount": 1,
        "text": "When a creature is slain, it deals 1 damage."
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/7/674f3a8a-4552-4289-b92a-06ce158f115c.jpg?1783906026"
    },
    {
      "id": "reflector-mage",
      "name": "Reflector Mage",
      "scryfallId": "9473fe01-83f6-4432-ab01-f7953d2ca904",
      "typeLine": "Creature \u2014 Human Wizard",
      "colors": [
        "U",
        "W"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 8,
        "target": "front",
        "cooldown": 18,
        "text": "Returns an opposing creature to hand."
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/4/9473fe01-83f6-4432-ab01-f7953d2ca904.jpg?1783937896"
    },
    {
      "id": "hellrider",
      "name": "Hellrider",
      "scryfallId": "7bbfd905-8c71-4389-9174-6e84bcbcf05c",
      "typeLine": "Creature \u2014 Devil",
      "colors": [
        "R"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 3,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "attack_ping",
        "amount": 1,
        "text": "Haste. When an ally attacks, it deals 1 damage."
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/b/7bbfd905-8c71-4389-9174-6e84bcbcf05c.jpg?1783930388"
    },
    {
      "id": "rumbling-baloth",
      "name": "Rumbling Baloth",
      "scryfallId": "93a56610-482b-4ddf-88e1-e4a2edf4fa0f",
      "typeLine": "Creature \u2014 Beast",
      "colors": [
        "G"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 4,
      "toughness": 4,
      "keywords": [],
      "ability": {
        "kind": "none",
        "text": "A heavy front-line beast."
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/3/93a56610-482b-4ddf-88e1-e4a2edf4fa0f.jpg?1783930355"
    },
    {
      "id": "bloodbraid-elf",
      "name": "Bloodbraid Elf",
      "scryfallId": "bb6a56ec-4b16-46d4-a1fc-4688e7a89574",
      "typeLine": "Creature \u2014 Elf Berserker",
      "colors": [
        "G",
        "R"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 2,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "enter_buff",
        "amount": 4,
        "target": "ally",
        "text": "Haste. Cascade strengthens an ally."
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/b/bb6a56ec-4b16-46d4-a1fc-4688e7a89574.jpg?1783908609"
    },
    {
      "id": "sheoldred-the-apocalypse",
      "name": "Sheoldred, the Apocalypse",
      "scryfallId": "d67be074-cdd4-41d9-ac89-0a0456c4e4b2",
      "typeLine": "Legendary Creature \u2014 Phyrexian Praetor",
      "colors": [
        "B"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 4,
      "toughness": 5,
      "keywords": [
        "deathtouch"
      ],
      "ability": {
        "kind": "enter_drain",
        "amount": 2,
        "mode": "flat",
        "target": "all",
        "text": "Deathtouch. Drawn cards drain 2 life."
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/6/d67be074-cdd4-41d9-ac89-0a0456c4e4b2.jpg?1783921327"
    },
    {
      "id": "serra-angel",
      "name": "Serra Angel",
      "scryfallId": "b8c5e74c-96e7-4a1f-93b7-14d776fe4b2d",
      "typeLine": "Creature \u2014 Angel",
      "colors": [
        "W"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 4,
      "toughness": 4,
      "keywords": [
        "flying",
        "vigilance"
      ],
      "ability": {
        "kind": "none",
        "text": "Flying and vigilance. It strikes the back line and keeps a shield."
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/8/b8c5e74c-96e7-4a1f-93b7-14d776fe4b2d.jpg?1787563091"
    },
    {
      "id": "mulldrifter",
      "name": "Mulldrifter",
      "scryfallId": "3de308cc-14ac-407e-99e7-568572ecd0e7",
      "typeLine": "Creature \u2014 Elemental",
      "colors": [
        "U"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_haste",
        "amount": 2,
        "text": "Flying. It draws two cards and quickens allies."
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/d/3de308cc-14ac-407e-99e7-568572ecd0e7.jpg?1783904564"
    },
    {
      "id": "gray-merchant-of-asphodel",
      "name": "Gray Merchant of Asphodel",
      "scryfallId": "00d001d0-fd29-4b7c-9d0e-9131b995f910",
      "typeLine": "Creature \u2014 Zombie",
      "colors": [
        "B"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 2,
      "toughness": 4,
      "keywords": [],
      "ability": {
        "kind": "enter_drain",
        "amount": 2,
        "mode": "devotion",
        "target": "all",
        "text": "Drains life equal to black devotion."
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/0/00d001d0-fd29-4b7c-9d0e-9131b995f910.jpg?1783909617"
    },
    {
      "id": "baneslayer-angel",
      "name": "Baneslayer Angel",
      "scryfallId": "4bd3014b-94bb-4a9f-92cf-239a2dcc7e97",
      "typeLine": "Creature \u2014 Angel",
      "colors": [
        "W"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 5,
      "keywords": [
        "flying",
        "first_strike",
        "lifelink",
        "vigilance",
        "protection"
      ],
      "ability": {
        "kind": "enter_shield",
        "amount": 12,
        "target": "self",
        "text": "Flying, first strike, lifelink, vigilance, and protection."
      },
      "art": "https://cards.scryfall.io/art_crop/front/4/b/4bd3014b-94bb-4a9f-92cf-239a2dcc7e97.jpg?1783930746"
    },
    {
      "id": "consecrated-sphinx",
      "name": "Consecrated Sphinx",
      "scryfallId": "c9bd60fc-2777-44bc-b314-a792e8e48360",
      "typeLine": "Creature \u2014 Sphinx",
      "colors": [
        "U"
      ],
      "manaValue": 6,
      "cost": 5,
      "power": 4,
      "toughness": 6,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "draw_attack",
        "amount": 2,
        "text": "Flying. When an enemy spell resolves, it draws and attacks sooner."
      },
      "art": "https://cards.scryfall.io/art_crop/front/c/9/c9bd60fc-2777-44bc-b314-a792e8e48360.jpg?1783921921"
    },
    {
      "id": "thundermaw-hellkite",
      "name": "Thundermaw Hellkite",
      "scryfallId": "a75f6bb4-ab06-42ca-a0df-326d9a098a26",
      "typeLine": "Creature \u2014 Dragon",
      "colors": [
        "R"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 5,
      "keywords": [
        "flying",
        "haste"
      ],
      "ability": {
        "kind": "stun_fliers",
        "ticks": 4,
        "amount": 1,
        "text": "Flying and haste. It singes and taps enemy fliers."
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/7/a75f6bb4-ab06-42ca-a0df-326d9a098a26.jpg?1783935524"
    },
    {
      "id": "thragtusk",
      "name": "Thragtusk",
      "scryfallId": "beda7acd-e970-4222-9577-5133765d6052",
      "typeLine": "Creature \u2014 Beast",
      "colors": [
        "G"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "enter_heal",
        "amount": 6,
        "target": "all",
        "onLeave": 4,
        "text": "Gains life as it enters, and again as it leaves."
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/e/beda7acd-e970-4222-9577-5133765d6052.jpg?1783923239"
    }
  ]
};
