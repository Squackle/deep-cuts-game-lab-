"""Austin Below's Austin map: real downtown Austin, Lady Bird Lake to UT, South Congress.

Read by build.py (python build.py austin). Every column and row is a real street. The downtown
grid is turned 18 degrees from north, the campus grid north of MLK about 6 degrees, and South
Congress, across Lady Bird Lake, has its own streets; the lattice follows all three.
"""
LAT0, LON0 = 30.27, -97.743
BEARING = 18.07  # the downtown grid's north-south streets, degrees east of north
MAIN_LANES = 'Purple Heart Trail'  # I-35's main lanes: '<' and '>' columns sit either side
HIGHWAY_REFS = ('I 35', 'Purple Heart')
CAMPUS = 'Texas'  # amenity=university grounds whose name has this: the UT campus
LAKE_NAME = 'LADY BIRD LAKE'
START = 'congress'

# West to east. Each column is a real north-south street:
# (name downtown, name north of MLK, name south of the lake). None: no street there, the line
# sits between its neighbours. A trailing '<' or '>' picks the west or east of two parallel roads.
COLUMNS = [
    ('Lamar Boulevard', None, 'Lamar Boulevard'), None, ('Pearl Street', None, 'South 5th Street'),
    ('West Avenue', None, 'Bouldin Avenue'), ('Rio Grande Street', 'Rio Grande Street', 'South 3rd Street'),
    ('Nueces Street', 'Nueces Street', 'South 2nd Street'), ('San Antonio Street', 'San Antonio Street', 'South 1st Street'),
    ('Guadalupe Street', 'Guadalupe Street', None), ('Lavaca Street', 'Whitis Avenue', 'Newton Street'),
    ('Colorado Street', 'University Avenue', 'Eva Street'), ('Congress Avenue', 'Speedway', 'Congress Avenue'),
    ('Brazos Street', None, 'Nickerson Street'), ('San Jacinto Boulevard', 'San Jacinto Boulevard', 'Brackenridge Street'),
    ('Trinity Street', 'Trinity Street', None), ('Neches Street', None, 'Newning Avenue'),
    ('Red River Street', 'Red River Street', 'East Side Drive'), ('Sabine Street', None, 'Alameda Drive'),
    # I-35: its two frontage roads are the map's last two lines; the main lanes run between them.
    ('Interstate 35<', 'Interstate 35<', 'Travis Heights Boulevard'), ('Interstate 35>', 'Interstate 35>', None),
]
# North to south. '+' rows are block-sized rows between named ones (across the lake, along
# South Congress where no street crosses). A tuple row is (name west of a column, name from it on, column).
ROWS = ['Dean Keeton', '25th', '24th', '23rd', '22nd', '21st', '20th', 'Martin Luther King',
        '18th', '17th', '16th', '15th', '14th', '13th', '12th', '11th', '10th', '9th', '8th', '7th',
        '6th', '5th', '4th', '3rd', '2nd', 'Cesar Chavez', '+', '+', '+', '+', '+',
        ('Barton Springs Road', 'West Riverside Drive', 7), '+', '+', '+', '+',
        'Academy Drive', 'James Street', 'Gibson Street', 'Elizabeth Street', 'Monroe Street',
        'Milton Street', 'Annie Street', 'Mary Street', 'Johanna Street']
MLK = ROWS.index('Martin Luther King')
LAKE_ROW = ROWS.index('Cesar Chavez')
SOUTH = next(j for j, r in enumerate(ROWS) if isinstance(r, tuple))  # Riverside: first row south of the lake
SHORT = {'Martin Luther King': 'MLK', 'Interstate 35<': 'I-35', 'Interstate 35>': 'I-35', 'Interstate 35': 'I-35',
         'Barton Springs Road': 'Riverside', 'West Riverside Drive': 'Riverside', 'Academy Drive': 'Academy',
         'South 5th Street': 'S 5th', 'South 3rd Street': 'S 3rd', 'South 2nd Street': 'S 2nd', 'South 1st Street': 'S 1st',
         'Congress Avenue': 'Congress', 'Travis Heights Boulevard': 'Travis Heights', 'East Side Drive': 'East Side',
         'Alameda Drive': 'Alameda'}

FEATURED = [  # id, name, lat, lon: the nearest free block becomes the named lot
    ('congress', 'Congress Avenue', 30.2652, -97.7442), ('plaza', 'Congress & 5th', 30.2680, -97.7429),
    ('trinity', 'Trinity', 30.2655, -97.7402), ('rainey', 'Rainey Street', 30.2590, -97.7392),
    ('seaholm', 'Seaholm', 30.2676, -97.7522), ('library', 'Shoal Creek', 30.2670, -97.7505),
    ('west-sixth', 'West Sixth', 30.2708, -97.7525), ('warehouse', 'Warehouse', 30.2682, -97.7460),
    ('republic', 'Republic Square', 30.2685, -97.7480), ('capitol-west', 'West Capitol', 30.2745, -97.7455),
    ('capitol-east', 'East Capitol', 30.2738, -97.7378), ('medical', 'Medical District', 30.2765, -97.7345),
    ('drag', 'The Drag', 30.2865, -97.7428), ('ut-west', 'West Campus', 30.2878, -97.7465),
    ('ut-east', 'East Campus', 30.2810, -97.7340),
]
ZONES = [  # id, name, colour, lat, lon (label), zone of each block is its nearest label
    ('ut', 'UT Austin', '#c98c61', 30.2862, -97.7400), ('capitol', 'Capitol', '#a7b8c4', 30.2760, -97.7410),
    ('seaholm', 'Seaholm', '#a4c8a6', 30.2690, -97.7530), ('warehouse', 'Warehouse', '#e0b184', 30.2690, -97.7470),
    ('congress', 'Congress', '#9fbddc', 30.2675, -97.7420), ('rainey', 'Rainey', '#c0a5ce', 30.2595, -97.7375),
    ('soco', 'South Congress', '#e3a49a', 30.2505, -97.7492),
]
POINTS = [  # where the city's own people come from and go, with homes/jobs/shops weights
    ('union', 30.2866, -97.7411, 10, 38, 19), ('campus', 30.2850, -97.7370, 26, 28, 8),
    ('government', 30.2765, -97.7390, 5, 46, 7), ('market', 30.2705, -97.7535, 29, 14, 26),
    ('lakefront', 30.2645, -97.7480, 45, 12, 18), ('office-core', 30.2672, -97.7425, 12, 58, 23),
    ('trail', 30.2585, -97.7370, 33, 7, 24), ('soco', 30.2495, -97.7493, 30, 11, 32),
]
LANDMARKS = {'capitol': (30.27472, -97.74033), 'ut': (30.28620, -97.73938)}
GROUNDS = 13105661  # OSM relation: Capitol Square
# Towers OpenStreetMap has no floor count for yet: floors from public records (CTBUH / Emporis /
# the buildings' own sites).
FLOORS = {'JW Marriott Austin': 34, 'W Austin': 37, '360 Condominiums': 44, 'Four Seasons Residences': 32,
          'Gables Park Tower': 28, 'Hyatt Regency Austin': 17, 'The Bowie': 36}
# Austin's landmark towers: real floors and architectural top (m), the crown drawn above the roof
# (m, part of that top), the game's crown style, and floor area (sq ft) where the outline misleads.
# Sources: CTBUH Skyscraper Center and Wikipedia's list of tallest buildings in Austin.
TOWERS = {
    'Waterline': dict(floors=74, top=311.5, crown=22, style='waterline'),       # 98 Red River, opened 2026: 1,022 ft, tallest in Texas
    'Sixth and Guadalupe': dict(floors=66, top=266.7, crown=24, style='sixth'),  # 875 ft
    'The Republic': dict(floors=48, top=215.8, crown=6, style='republic'),      # 708 ft
    'The Independent': dict(floors=58, top=210.3, crown=0, style='independent'),  # 690 ft, the "Jenga" tower
    'The Austonian': dict(floors=56, top=208.2, crown=12, style='austonian'),   # 683 ft
    '360 Condominiums': dict(floors=44, top=171.6, crown=6, style='spire'),     # 563 ft
    'Block 185': dict(floors=35, top=179.5, crown=14, style='sixth', label='Google'),  # 500 W 2nd, Google's tower, 589 ft
    'Indeed Tower': dict(floors=36, top=179.2, crown=12, style='republic'),     # 588 ft
    'Frost Bank Tower': dict(floors=33, top=156.9, crown=32, style='frost', gfa=535078),  # 515 ft, 535,078 sq ft
    'Austin Proper': dict(floors=32, top=121.0, crown=4, style='republic'),     # Austin Proper Hotel & Residences
    'ATX Tower': dict(floors=58, top=205.7, crown=6, style='spire'),
    'Modern Austin Residences': dict(floors=55, top=200.6, crown=6, style='republic'),
}
HEIGHT_KEYS = ('height', 'min_height', 'building:levels', 'building:min_level', 'roof:levels')
FRAMED = {'Frost Bank Tower'}  # drawn by its own art: keep its outline
SKIP_NAMES = {'Texas State Capitol', 'Main Building', 'UT Tower'}  # drawn by hand in the game

# Land, $ per sq ft of ground. Estimates from published downtown Austin land sales and Travis
# Central Appraisal District land values, 2021-2025 (not appraisals): the CBD core near Congress
# about $1,000-1,500, Rainey / Warehouse / Seaholm $800-1,000, Capitol east and the medical
# district $400-600, West Campus $400-700, South Congress $500-800, east of I-35 $250-400.
LAND_RATE = {'core': 1450, 'cbd': 1200, 'cbd-north': 950, 'warehouse': 950, 'rainey': 950, 'east-cbd': 800,
             'capitol-west': 600, 'capitol': 650, 'capitol-east': 480, 'drag': 700, 'west-campus': 600, 'campus-east': 450,
             'soco': 750, 'soco-waterfront': 850, 'bouldin': 520, 'travis-heights': 480, 'east': 320}


def col_band(col, j):
    """A column's street name at row j: downtown, north of MLK, or south of the lake."""
    return col[2] if j >= SOUTH else col[0] if j >= MLK else col[1]


def skip_crossing(name, j):
    # Lamar bends away north-west above 12th: past there the edge follows the grid instead.
    return name == 'Lamar Boulevard' and MLK <= j < ROWS.index('12th')


def house_area(x, y):
    """building=yes houses off the main streets (Bouldin, Travis Heights, West Campus) are homes."""
    return y >= SOUTH and int(x) not in (9, 10) or y < MLK


def featured_ok(fid, c, featured):
    """Nearest block that is free or low-rise (a few floors at most), as a developer would pick."""
    congress = next(k for k, col in enumerate(COLUMNS) if col and col[0] == 'Congress Avenue')
    on_congress = fid in ('congress', 'plaza')  # these two sit on Congress Avenue, in the Capitol view corridor
    # The library block faces Seaholm across one block, on the same street, as the real ones nearly do.
    beside = featured.get('seaholm') if fid == 'library' else None
    return (c['y'] <= LAKE_ROW and
            ('existing' not in c or c['existing']['floors'] <= (8 if on_congress or beside else 3)) and
            (not on_congress or c['x'] in (congress - 1, congress) and c['y'] >= ROWS.index('11th')) and
            (not beside or abs(c['x'] - beside['x']) + abs(c['y'] - beside['y']) <= 2 and (c['x'] == beside['x'] or c['y'] == beside['y'])))


def corner_row(y, j, row_name):
    return row_name(j) if y <= LAKE_ROW or j >= SOUTH else 'Lakeshore'


def extra(to_grid, P):
    """The Capitol and UT Tower (drawn by hand in the game) and the Capitol view corridor."""
    congress = next(k for k, c in enumerate(COLUMNS) if c and c[0] == 'Congress Avenue')
    return {'capitol': [round(v, 3) for v in to_grid(P(*LANDMARKS['capitol']))],
            'ut': [round(v, 3) for v in to_grid(P(*LANDMARKS['ut']))],
            'corridor': {'x': congress, 'from': ROWS.index('11th')}}


def land_rate(x, y):
    """Land, $ per sq ft, for a block by where it sits (see LAND_RATE)."""
    r = ROWS.index
    if x >= len(COLUMNS) - 2:
        return LAND_RATE['east']
    if y >= SOUTH:  # South Congress, Bouldin Creek, Travis Heights
        if y < ROWS.index('Academy Drive'):
            return LAND_RATE['soco-waterfront'] if 5 <= x <= 14 else LAND_RATE['bouldin']
        if x in (9, 10):
            return LAND_RATE['soco']
        return LAND_RATE['bouldin'] if x < 9 else LAND_RATE['travis-heights']
    if y > LAKE_ROW:
        return LAND_RATE['soco-waterfront']
    if y < MLK:  # UT and West Campus
        if x in (6, 7):
            return LAND_RATE['drag']
        return LAND_RATE['west-campus'] if x < 6 else LAND_RATE['campus-east']
    if y >= r('7th'):
        if 7 <= x <= 12:
            return LAND_RATE['core'] if x in (9, 10) and r('2nd') >= y >= r('7th') else LAND_RATE['cbd']
        return LAND_RATE['warehouse'] if x < 7 else LAND_RATE['rainey'] if y >= r('3rd') else LAND_RATE['east-cbd']
    if y >= r('11th'):
        return LAND_RATE['cbd-north'] if 7 <= x <= 12 else LAND_RATE['capitol-west'] if x < 7 else LAND_RATE['east-cbd'] * .85
    return LAND_RATE['capitol'] if 7 <= x <= 12 else LAND_RATE['capitol-west'] if x < 7 else LAND_RATE['capitol-east']
