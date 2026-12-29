"""Austin Below's Houston map: downtown Houston, Buffalo Bayou to Jefferson Street.

Read by build.py (python build.py houston). Downtown's grid is turned about 35 degrees: the
map's columns are the streets that run with Main Street (Bagby to Hamilton) and its rows the
streets across them, from Commerce Street by the bayou down to Jefferson Street by the Pierce Elevated.
METRORail's Red Line runs on Main Street, and under it all is the downtown tunnel network.
"""
LAT0, LON0 = 29.757, -95.366
BEARING = 34.7  # Main Street's bearing, degrees east of north
CELL_M = 100   # a map block is about 100 m across here (Austin's are 108 m)
HIGHWAY_NAME = 'I-45'
HIGHWAY_REFS = ('I 45', 'I 69', 'US 59', 'Gulf Freeway', 'Eastex Freeway', 'Pierce Elevated')
LAKE_NAME = 'BUFFALO BAYOU'

# The map's west to east: streets that run with Main Street, from the bayou side to the east.
COLUMNS = [(name,) for name in (
    'Bagby Street', 'Brazos Street', 'Smith Street', 'Louisiana Street', 'Milam Street', 'Travis Street', 'Main Street',
    'Fannin Street', 'San Jacinto Street', 'Caroline Street', 'Austin Street', 'La Branch Street',
    'Crawford Street', 'Jackson Street', 'Chenevert Street', 'Hamilton Street')]
# North to south: the cross streets, from the bayou to Jefferson Street.
ROWS = ['Commerce Street', 'Franklin Street', 'Congress Street', 'Preston Street', 'Prairie Street', 'Texas Avenue',
        'Capitol Street', 'Rusk Street', 'Walker Street', 'McKinney Street', 'Lamar Street', 'Dallas Street',
        'Polk Street', 'Clay Street', 'Bell Street', 'Leeland Street', 'Pease Street', 'Jefferson Street']
SHORT = {'Texas Avenue': 'Texas'}

FEATURED = [  # id, name, lat, lon: the nearest free or low-rise block becomes the named lot
    ('main-street', 'Main Street Square', 29.7560, -95.3655), ('market-square', 'Market Square', 29.7622, -95.3628),
    ('theater', 'Theater District', 29.7620, -95.3685), ('discovery', 'Discovery Green', 29.7527, -95.3590),
    ('ballpark', 'Ballpark', 29.7566, -95.3560), ('bayou', "Allen's Landing", 29.7638, -95.3610),
    ('city-hall', 'City Hall', 29.7597, -95.3698), ('houston-center', 'Houston Center', 29.7555, -95.3625),
    ('pierce', 'Pierce', 29.7488, -95.3700), ('convention', 'Avenida', 29.7510, -95.3585),
]
ZONES = [  # id, name, colour, lat, lon (label): each block's zone is its nearest label
    ('theater', 'Theater District', '#c0a5ce', 29.7625, -95.3690), ('historic', 'Historic District', '#e0b184', 29.7625, -95.3620),
    ('core', 'Main Street', '#9fbddc', 29.7565, -95.3655), ('east', 'East Downtown', '#e3a49a', 29.7545, -95.3570),
    ('south', 'South Downtown', '#a4c8a6', 29.7495, -95.3665),
]
# Land, $ per sq ft of ground: published downtown Houston land sales and Harris Central Appraisal
# District values, 2021-2025 (estimates, not appraisals): the core along Main and Louisiana about
# $250-350, the Historic District and Theater District $180-250, the convention side and south
# downtown $100-160.
ZONE_RATE = {'theater': 230, 'historic': 210, 'core': 300, 'east': 150, 'south': 120}
# What each zone's blocks are good for: [homes, offices, shops and hotels], 0-1.
ZONE_DEMAND = {'theater': [.72, .78, .86], 'historic': [.88, .58, .84], 'core': [.62, .95, .72],
               'east': [.80, .55, .90], 'south': [.86, .52, .66]}
POINTS = [  # where the city's own people come from and go, with homes/jobs/shops weights
    ('financial', 29.7578, -95.3665, 8, 60, 16), ('market-square', 29.7620, -95.3625, 30, 10, 26),
    ('theater', 29.7625, -95.3690, 10, 22, 30), ('discovery-green', 29.7530, -95.3595, 34, 12, 24),
    ('ballpark', 29.7568, -95.3555, 12, 14, 34), ('midtown', 29.7480, -95.3700, 42, 8, 18),
    ('city-hall', 29.7600, -95.3695, 6, 44, 6), ('houston-center', 29.7560, -95.3615, 10, 50, 18),
]
# Houston's landmark towers: real floors and architectural top (m), the crown drawn above the
# roof (m, part of that top) and the game's crown style. Sources: CTBUH Skyscraper Center and
# Wikipedia's list of tallest buildings in Houston.
TOWERS = {
    'JPMorgan Chase Tower': dict(floors=75, top=305.4, crown=4, style='republic'),   # 1,002 ft
    'Wells Fargo Plaza': dict(floors=71, top=302.4, crown=6, style='independent'),    # 992 ft
    '609 Main': dict(floors=48, top=230, crown=6, style='republic'),
    'Fulbright Tower': dict(floors=51, top=221, crown=4, style='republic'),
    'CenterPoint Energy Plaza': dict(floors=46, top=219.8, crown=4, style='republic'),
    'One Shell Plaza': dict(floors=50, top=217.6, crown=6, style='republic'),
    'Heritage Plaza': dict(floors=53, top=232, crown=22, style='spire'),             # stepped Maya crown
    'TC Energy Center': dict(floors=56, top=242, crown=16, style='sixth'),
}
# Rents, sale prices and build costs against Austin's (1): downtown Houston asks about 70% of
# Austin's office rent and three quarters of its apartment rent; building costs a little less.
MARKET = {'rent': .72, 'build': .92}
START = 'main-street'
