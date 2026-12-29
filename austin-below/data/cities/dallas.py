"""Austin Below's Dallas map: the Main Street District, Pacific Avenue to City Hall.

Read by build.py (python build.py dallas). Downtown Dallas's main grid is turned about 75
degrees: the map's rows are Pacific, Elm, Main, Commerce, Jackson, Wood, Young and Marilla,
and its columns the streets across them from Houston Street (by Dealey Plaza) to Cesar Chavez
Boulevard. Its blocks are long one way, so the longest are split in two or three map blocks
(None columns: no street there). DART's light rail runs along Pacific and Bryan, and the D2
subway was planned under this grid.
"""
LAT0, LON0 = 32.780, -96.799
BEARING = 146  # the cross streets' bearing, degrees east of north
CELL_M = 80    # a map block is about 80 m across here (Austin's are 108 m)
HIGHWAY_NAME = 'I-30'
HIGHWAY_REFS = ('I 30', 'I 35E', 'I 345', 'US 75', 'Spur 366')

# West to east (from Dealey Plaza): the streets across Main Street.
COLUMNS = [('Houston Street',), ('Record Street',), ('Market Street',), ('Austin Street',), ('Lamar Street',), None,
           ('Griffin Street',), None, ('Field Street',), None, ('Akard Street',), None, None, ('Ervay Street',), None,
           ('Saint Paul Street',), None, ('Harwood Street',), ('Olive Street',), ('Pearl',), ('César Chávez Boulevard',)]
# North to south: Pacific Avenue (DART's light rail) to Marilla Street (City Hall), then two
# blocks' worth past it.
ROWS = ['Pacific Avenue', 'Elm Street', 'Main Street', 'Commerce Street', 'Jackson Street', 'Wood Street',
        'Young Street', 'Marilla Street', '+', '+']
SHORT = {'César Chávez Boulevard': 'César Chávez', 'Saint Paul Street': 'St. Paul', 'Pearl': 'Pearl'}

FEATURED = [  # id, name, lat, lon: the nearest free or low-rise block becomes the named lot
    ('main-street', 'Main Street', 32.7810, -96.7975), ('west-end', 'West End', 32.7810, -96.8060),
    ('thanks-giving', 'Thanks-Giving Square', 32.7815, -96.7990), ('garden', 'Main Street Garden', 32.7815, -96.7925),
    ('farmers-market', 'Farmers Market', 32.7765, -96.7900), ('city-hall', 'City Hall', 32.7765, -96.7970),
    ('akard', 'Akard', 32.7795, -96.7985), ('pacific', 'Pacific Plaza', 32.7830, -96.7955),
    ('deep-ellum', 'Deep Ellum edge', 32.7830, -96.7880), ('convention', 'Convention Center', 32.7760, -96.8020),
]
ZONES = [  # id, name, colour, lat, lon (label): each block's zone is its nearest label
    ('west-end', 'West End', '#e0b184', 32.7812, -96.8060), ('core', 'Main Street', '#9fbddc', 32.7808, -96.7980),
    ('east', 'East Downtown', '#c0a5ce', 32.7820, -96.7900), ('south', 'Farmers Market', '#a4c8a6', 32.7760, -96.7930),
    ('civic', 'Civic Center', '#e3a49a', 32.7765, -96.8010),
]
# Land, $ per sq ft of ground: published downtown Dallas land sales and Dallas Central Appraisal
# District values, 2021-2025 (estimates, not appraisals): the Main Street core about $200-300,
# the West End and east downtown $150-220, the Farmers Market and civic centre $90-150.
ZONE_RATE = {'west-end': 190, 'core': 260, 'east': 200, 'south': 130, 'civic': 120}
ZONE_DEMAND = {'west-end': [.80, .62, .86], 'core': [.70, .90, .80], 'east': [.88, .60, .84],
               'south': [.86, .50, .70], 'civic': [.60, .80, .60]}
POINTS = [  # where the city's own people come from and go, with homes/jobs/shops weights
    ('main-street', 32.7810, -96.7975, 22, 40, 26), ('west-end', 32.7815, -96.8060, 14, 18, 30),
    ('arts', 32.7880, -96.8000, 26, 30, 20), ('deep-ellum', 32.7835, -96.7860, 40, 8, 32),
    ('farmers-market', 32.7760, -96.7890, 38, 6, 22), ('city-hall', 32.7765, -96.7975, 4, 46, 4),
    ('akard', 32.7795, -96.7990, 8, 56, 14),
]
# Dallas's landmark towers: real floors and architectural top (m), the crown drawn above the roof
# (m, part of that top) and the game's crown style. Sources: CTBUH Skyscraper Center and
# Wikipedia's list of tallest buildings in Dallas.
TOWERS = {
    'Bank of America Plaza': dict(floors=72, top=280.7, crown=12, style='spire'),  # 921 ft, green argon outline
    'Renaissance Tower': dict(floors=56, top=270, crown=26, style='sixth'),          # 886 ft with its spires
    'Comerica Bank': dict(floors=60, top=240, crown=12, style='republic', label='Comerica Bank Tower'),
    'Santander Tower': dict(floors=50, top=197, crown=6, style='republic'),
}
# Rents, sale prices and build costs against Austin's (1): downtown Dallas asks about four
# fifths of Austin's rents; building costs a little less.
MARKET = {'rent': .8, 'build': .92}
START = 'main-street'
