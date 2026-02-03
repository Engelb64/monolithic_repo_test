import { buildFilteredMCCMap, buildMCCMap, type MCCMap } from "./MCC";

/** aka Corpay groupName */
export type MCCGroupCode =
  | "fuel"
  | "vehicleMaintenance"
  | "lodging"
  | "carRentals"
  | "airline"
  | "miscTransportation"
  | "restaurants"
  | "businessServices"
  | "financialServices"
  | "legalAndInsurance"
  | "medical"
  | "miscLodging"
  | "misc";

/**
 * Corpay MCC group
 */
export type MCCGroup = {
  /** aka Corpay mccGroup, e.g. "30001" */
  ID: string;
  /** aka Corpay groupName, e.g. "fuel" */
  code: MCCGroupCode;
  /** List of MCCs in this group */
  mccs: MCCMap;
  /** Friendly name from Center Product team e.g. "Fuel and Service Stations" */
  name: string;
};

/**
 * Helper filter for tests that need to filter on specific segments of MCCs
 * (but without any extras included in the MCCGroup).
 */
export const filterHotelSpecificMCCs = (mcc) => mcc >= "3501" && mcc <= "3999";

/**
 * Helper filter for tests that need to filter on specific segments of MCCs
 * (but without any extras included in the MCCGroup.
 */
export const filterCarRentalSpecificMCCs = (mcc) => mcc >= "3351" && mcc <= "3500";

/**
 * Helper filter for tests that need to filter on specific segments of MCCs
 * (but without any extras included in the MCCGroup.
 */
export const filterAirlineSpecificMCCs = (mcc) => mcc >= "3000" && mcc <= "3350";

/**
 * Corpay MCC Groups from:
 * https://ctrid.sharepoint.com/:f:/s/Engineering/EkeG-c6C_dZMndUzWplNlSsBn9DKPLq_QZu7fe1mb_Rx6g?e=cXgpSn
 *
 * Note: In order to make this easier to keep up to date with copy/paste from the Corpay spreadsheet, these
 * do not use the filter*MCCs functions.
 */
export const MCCGroups: Readonly<Record<MCCGroupCode, MCCGroup>> = {
  fuel: {
    ID: "30001",
    code: "fuel",
    name: "Fuel and Service Stations", // Corpay PDF: Fuel Group
    mccs: buildMCCMap([
      "0763", // AGRICULTURAL COOPERA
      "4468", // MARINAS, MARINE SERV
      "5499", // MISCELLANEOUS FOOD S
      "5541", // GAS / SERVICE STATIO
      "5542", // FUEL DISPENSER AUTOM
      "5983", // FUEL DEALERS COAL FU
      "9752", // U.K. PETROL STATIONS
    ]),
  },
  vehicleMaintenance: {
    ID: "30002",
    code: "vehicleMaintenance",
    name: "Vehicle Maintenance & Repair", // Corpay PDF: Maintenance Group
    mccs: buildMCCMap([
      "4582", // AIRPORTS AIRPORT TER
      "5013", // MOTOR VEHICLE SUPPLI
      "5172", // PETROLEUM AND PETROL
      "5511", // AUTOMOBILE AND TRUCK
      "5521", // AUTOMOBILE AND TRUCK
      "5531", // AUTO STORE HOME SUPP
      "5532", // AUTOMOTIVE TIRE STOR
      "5533", // AUTOMOTIVE PARTS ACC
      "5599", // MISCELLANEOUS AUTOMO
      "5935", // WRECKING YARDS
      "7513", // TRUCK AND UTILITY TR
      "7531", // AUTOMOTIVE BODY REPA
      "7534", // TIRE RETREADING AND
      "7535", // AUTOMOTIVE PAINT SHO
      "7538", // AUTOMOTIVE SERVICE S
      "7542", // CAR WASHES
      "7549", // TOWING SERVICES
      "7692", // WELDING REPAIR
      "7699", // MISCELLANEOUS REPAIR
    ]),
  },
  lodging: {
    ID: "300003",
    code: "lodging",
    name: "Hotels & Hospitality Services", // Corpay PDF: T & E Group, Hotels
    mccs: buildFilteredMCCMap(filterHotelSpecificMCCs, [
      /*
      These two MCCs are in Corpay's spreadsheet but the numbers are in the "airline"
      range and they appear to be very old records. Corpay agrees that they are probably
      defunct (but they are still in the process of getting them removed from their database).
      "3273", // RICA HOTELS 1 (see also 3723 RICA HOTELS 2)
      "3274", // INTER NOR HOTELS 1 (see also 3724 INTER NOR HOTELS 2)
      */
      "3501", // HOLIDAY INNS
      "3502", // BEST WESTERN HOTELS
      "3503", // SHERATON (SHERATON H
      "3504", // HILTON
      "3505", // FORTE HOTELS
      "3506", // GOLDEN TULIP HOTELS
      "3507", // FRIENDSHIP INNS
      "3508", // QUALITY INNS
      "3509", // MARRIOTT HOTELS
      "3510", // DAYS INNS
      "3511", // ARABELLA HOTELS
      "3512", // INTERCONTINENTAL HOT
      "3513", // WESTIN (WESTIN HOTEL
      "3514", // AMERISUITES
      "3515", // RODEWAY INNS
      "3516", // LA QUINTA INNS
      "3517", // AMERICANA HOTELS
      "3518", // SOL HOTELS
      "3519", // PULLMAN INTERNATIONA
      "3520", // MERIDIEN HOTELS
      "3521", // ROYAL LAHAINA RESORT
      "3522", // TOKYO HOTEL
      "3523", // PENINSULA HOTELS
      "3524", // WELCOMGROUP HOTELS
      "3525", // DUNFEY HOTELS
      "3526", // PRINCE HOTELS
      "3527", // WESTIN HOTELS/MAUI P
      "3528", // RED LION INNS
      "3529", // CP (CANADIAN PACIFIC
      "3530", // RENAISSANCE HOTELS
      "3531", // KAUAI COCONUT BEACH
      "3532", // ROYAL KONA RESORT
      "3533", // HOTEL IBIS
      "3534", // SOUTHERN PACIFIC HOT
      "3535", // HILTON INTERNATIONAL
      "3536", // AMFAC HOTELS
      "3537", // ANA HOTELS
      "3538", // CONCORDE HOTELS
      "3539", // SUMMERFIELD SUITES H
      "3540", // IBEROTEL HOTELS
      "3541", // HOTEL OKURA
      "3542", // ROYAL HOTELS
      "3543", // FOUR SEASONS HOTELS
      "3544", // CIGA HOTELS
      "3545", // SHANGRI-LA INTERNATI
      "3546", // HOTEL SIERRA
      "3547", // BREAKERS RESORT
      "3548", // HOTELS MELIA
      "3549", // AUBERGE DES GOVERNEU
      "3550", // REGAL 8 INNS
      "3551", // MIRAGE HOTEL AND CAS
      "3552", // COAST HOTEL
      "3553", // PARK INNS INTERNATIO
      "3554", // PINEHURST RESORT
      "3555", // TREASURE ISLAND HOTE
      "3556", // BARTON CREEK RESORT
      "3557", // MANHATTEN EAST SUITE
      "3558", // JOLLY HOTELS
      "3559", // CANDLEWOOD SUITES
      "3560", // ALADDIN RESORT AND C
      "3561", // GOLDEN NUGGET
      "3562", // COMFORT INNS
      "3563", // JOURNEY'S END MOTELS
      "3564", // SAM'S TOWN HOTEL AND
      "3565", // RELAX INNS
      "3566", // GARDEN PLACE HOTEL
      "3567", // SOHO GRAND HOTEL
      "3568", // LADBROKE HOTELS
      "3569", // RADISSON BLU
      "3570", // FORUM HOTELS
      "3571", // GRAND WAILEA RESORT
      "3572", // MIYAKO HOTEL
      "3573", // SANDMAN HOTELS
      "3574", // VENTURE INN
      "3575", // VAGABOND HOTELS
      "3576", // LA QUINTA RESORT
      "3577", // MANDARIN ORIENTAL HO
      "3578", // FRANKENMUTH BAVARIAN
      "3579", // HOTEL MERCURE
      "3580", // HOTEL DEL CORONADO
      "3581", // DELTA HOTELS
      "3582", // CALIFORNIA HOTEL AND
      "3583", // RADISSON BLU
      "3584", // PRINCESS HOTELS INTE
      "3585", // HUNGAR HOTELS
      "3586", // SOKOS HOTEL
      "3587", // DORAL HOTELS
      "3588", // HELMSLEY HOTELS
      "3589", // DORAL GOLF RESORT
      "3590", // FAIRMONT HOTELS
      "3591", // SONESTA HOTELS
      "3592", // OMNI HOTELS
      "3593", // CUNARD HOTELS
      "3594", // ARIZONA BILTMORE
      "3595", // HOSPITALITY INNS
      "3596", // WYNN LAS VEGAS
      "3597", // RIVERSIDE RESORT AND
      "3598", // REGENT INTERNATIONAL
      "3599", // PANNONIA HOTELS
      "3600", // SADDLEBROOK RESORT-T
      "3601", // TRADEWINDS RESORTS
      "3602", // HUDSON HOTEL
      "3603", // NOAH'S HOTEL
      "3604", // HILTON GARDEN INN
      "3605", // JURYS DOYLE HOTEL GR
      "3606", // JEFFERSON HOTEL
      "3607", // FONTAINEBLEAU RESORT
      "3608", // GAYLORD OPRYLAND
      "3609", // GAYLORD PALMS
      "3610", // GAYLORD TEXAN
      "3611", // C MON INN
      "3612", // MOVENPICK
      "3613", // MICROTEL INN AND SUI
      "3614", // AMERICINN
      "3615", // TRAVELODGE
      "3616", // HERMITAGE HOTEL
      "3617", // AMERICA'S BEST VALUE
      "3618", // GREAT WOLF
      "3619", // ALOFT (ALOFT HOTELS)
      "3620", // BINION'S HORSESHOE C
      "3621", // EXTENDED STAY
      "3622", // MERLIN HOTEL GROUP
      "3623", // DORINT HOTELS
      "3624", // LADY LUCK HOTEL AND
      "3625", // HOTEL UNIVERSALE
      "3626", // STUDIO PLUS
      "3627", // EXTENDED STAY AMERIC
      "3628", // EXCALIBUR HOTEL AND
      "3629", // DAN HOTELS
      "3630", // TOKYU HOTELS
      "3631", // THE PHOENICIAN
      "3632", // PHOENICIAN
      "3633", // RANK HOTELS
      "3634", // SWISSOTEL
      "3635", // RESO HOTEL
      "3636", // SAROVA HOTELS
      "3637", // RAMADA INNS
      "3638", // HOWARD JOHNSON
      "3639", // MOUNT CHARLOTTE THIS
      "3640", // HYATT HOTELS
      "3641", // SOFITEL HOTELS
      "3642", // NOVOTEL HOTELS
      "3643", // STEIGENBERGER HOTELS
      "3644", // ECONOLODGES
      "3645", // QUEENS MOAT HOUSES
      "3646", // SWALLOW HOTELS
      "3647", // HUSA HOTELS
      "3648", // DE VERA HOTELS
      "3649", // RADISSON
      "3650", // RED ROOF INNS
      "3651", // IMPERIAL LONDON HOTE
      "3652", // EMBASSY HOTELS
      "3653", // PENTA HOTELS
      "3654", // LOEWS HOTELS
      "3655", // SCANDIC HOTELS
      "3656", // SARA HOTELS
      "3657", // OBEROI HOTELS
      "3658", // NEW OTANI HOTELS
      "3659", // TAJ HOTELS INTERNATI
      "3660", // KNIGHTS INN
      "3661", // OTANI HOTELS
      "3662", // CIRCUS CIRCUS HOTEL
      "3663", // HOTELES EL PRESIDENT
      "3664", // FLAG INNS
      "3665", // HAMPTON INN/HAMPTON
      "3666", // STAKIS HOTELS
      "3667", // LUXOR HOTEL AND CASI
      "3668", // MARITIM HOTELS
      "3669", // EL DORADO HOTEL AND
      "3670", // ARCADE HOTELS
      "3671", // ARCTIA HOTELS
      "3672", // CAMPANILE HOTELS
      "3673", // IBUSZ HOTELS
      "3674", // RANTASIPI HOTELS
      "3675", // INTERHOTEL CEDOK
      "3676", // MONTE CARLO HOTEL AN
      "3677", // CLIMAT DE FRANCE HOT
      "3678", // CUMULUS HOTELS
      "3679", // SILVER LEGACY HOTEL
      "3680", // HOTEIS OTHAN
      "3681", // ADAMS MARK HOTELS
      "3682", // SAHARA HOTEL AND CAS
      "3683", // BRADBURY SUITES
      "3684", // BUDGET HOSTS INNS
      "3685", // BUDGETEL INNS
      "3686", // SUSSE CHALET
      "3687", // CLARION HOTELS
      "3688", // COMPRI HOTELS
      "3689", // CONSORT HOTELS
      "3690", // COURTYARD BY MARRIOT
      "3691", // DILLON INN
      "3692", // DOUBLETREE
      "3693", // DRURY INN
      "3694", // ECONOMY INNS OF AMER
      "3695", // EMBASSY SUITES
      "3696", // EXCEL INN
      "3697", // FAIRFIELD HOTELS
      "3698", // HARLEY HOTELS
      "3699", // MIDWAY MOTOR LODGE
      "3700", // MOTEL 6
      "3701", // GUEST QUARTERS
      "3702", // REGISTRY HOTELS
      "3703", // RESIDENCE INN
      "3704", // ROYCE HOTELS
      "3705", // SANDMAN INN
      "3706", // SHILO INN
      "3707", // SHONEY'S INN
      "3708", // VIRGIN RIVER HOTEL A
      "3709", // SUPER 8 MOTELS
      "3710", // THE RITZ-CARLTON
      "3711", // FLAG INNS (AUSTRALIA
      "3712", // BUFFALO BILL'S HOTEL
      "3713", // QUALITY PACIFIC HOTE
      "3714", // FOUR SEASONS (AUSTRA
      "3715", // FAIRFIELD INN
      "3716", // CARLTON HOTELS
      "3717", // CITY LODGE HOTELS
      "3718", // KAROS HOTELS
      "3719", // PROTEA HOTELS
      "3720", // SOUTHERN SUN HOTELS
      "3721", // CONRAD HOTELS
      "3722", // WYNDHAM
      "3723", // RICA HOTELS 2
      "3724", // INTER NOR HOTELS 2
      "3725", // SEA PINES RESORT
      "3726", // RIO SUITES
      "3727", // BROADMOOR HOTEL
      "3728", // BALLYS HOTEL AND CAS
      "3729", // JOHN ASCUAGAS NUGGET
      "3730", // MGM GRAND HOTEL
      "3731", // HARRAHS HOTELS AND C
      "3732", // OPRYLAND HOTEL
      "3733", // BOCA RATON RESORT
      "3734", // HARVEY BRISTOL HOTEL
      "3735", // MASTERS ECONOMY INNS
      "3736", // COLORADO BELLE EDGEW
      "3737", // RIVIERA HOTEL AND CA
      "3738", // TROPICANA RESORT AND
      "3739", // WOODSIDE HOTELS AND
      "3740", // MARRIOT/TOWN PLACE S
      "3741", // MILLENNIUM HOTELS
      "3742", // CLUB MED
      "3743", // BILTMORE HOTEL AND S
      "3744", // CAREFREE RESORTS
      "3745", // ST. REGIS HOTEL
      "3746", // ELIOT HOTELS
      "3747", // CLUB CORP/CLUB RESOR
      "3748", // WELLESLEY INNS
      "3749", // BEVERLY HILLS HOTEL
      "3750", // CROWNE PLAZA / SIX C
      "3751", // HOMEWOOD SUITES
      "3752", // PEABODY HOTELS
      "3753", // GREENBRIAR RESORTS
      "3754", // AMELIA ISLAND PLANTA
      "3755", // HOMESTEAD
      "3756", // TOYOKO INN
      "3757", // CANYON RANCH
      "3758", // KAHALA MANDARIN ORIE
      "3759", // ORCHID AT MAUNA LAI
      "3760", // HALEKULANI HOTEL/WAI
      "3761", // PRIMADONNA HOTEL AND
      "3762", // WHISKEY PETE'S HOTEL
      "3763", // CHATEAU ELAN WINERY
      "3764", // BEAU RIVAGE HOTEL AN
      "3765", // BELLAGIO
      "3766", // FREMONT HOTEL AND CA
      "3767", // MAIN STREET HOTEL AN
      "3768", // SILVER STAR HOTEL AN
      "3769", // STRATOSPHERE HOTEL &
      "3770", // SPRING HILL SUITES
      "3771", // CAESARS RESORT
      "3772", // NEMACOLIN WOODLANDS
      "3773", // VENETIAN RESORT HOTE
      "3774", // NEW YORK, NEW YORK H
      "3775", // OCEAN DUNES RESORT A
      "3776", // NEVELE GRANDE RESORT
      "3777", // MANDALAY BAY RESORT
      "3778", // FOUR POINTS HOTELS
      "3779", // W HOTELS
      "3780", // DISNEY RESORTS
      "3781", // PATRICIA GRAND RESOR
      "3782", // ROSEN HOTELS & RESOR
      "3783", // TOWN AND COUNTRY RES
      "3784", // FIRST HOSPITALITY HO
      "3785", // OUTRIGGER HOTELS AND
      "3786", // OHANA HOTELS OF HAWA
      "3787", // CARIBE ROYALE RESORT
      "3788", // ALA MOANA HOTEL
      "3789", // SMUGGLERS NOTCH RESO
      "3790", // RAFFLES HOTELS
      "3791", // STAYBRIDGE SUITES
      "3792", // CLARIDGE CASINO HOTE
      "3793", // THE FLAMINGO HOTELS
      "3794", // GRAND CASINO HOTELS
      "3795", // PARIS LAS VEGAS HOTE
      "3796", // PEPPERMILL HOTEL CAS
      "3797", // ATLANTIC CITY HILTON
      "3798", // EMBASSY VACATION RES
      "3799", // HALE KOA HOTEL
      "3800", // HOMESTEAD SUITES
      "3801", // WILDERNESS HOTEL AND
      "3802", // THE PALACE HOTEL
      "3803", // THE WIGWAM GOLF RESO
      "3804", // THE DIPLOMAT COUNTRY
      "3805", // THE ATLANTIC
      "3806", // PRINCEVILLE RESORT
      "3807", // ELEMENT
      "3808", // LXR EL SAN JUAN HOTE
      "3809", // COUNCIL BLUFFS
      "3810", // LA COSTA RESORT
      "3811", // PREMIER TRAVEL INNS
      "3812", // HYATT PLACE
      "3813", // HOTEL INDIGO
      "3814", // THE ROOSEVELT HOTEL
      "3815", // HOLIDAY INN NICKELOD
      "3816", // HOME2 SUITES BY HILT
      "3817", // AFFINA
      "3818", // MAINSTAY SUITES
      "3819", // OXFORD SUITES
      "3820", // JUMEIRAH ESSEX HOUSE
      "3821", // CARIBE ROYALE
      "3822", // CROSSLAND
      "3823", // GRAND SIERRA RESORT
      "3824", // ARIA (ARIA RESORT AN
      "3825", // VDARA (VDARA HOTEL A
      "3826", // AUTOGRAPH
      "3827", // GALT HOUSE
      "3828", // COSMOPOLITAN LAS VEG
      "3829", // COUNTRY INN BY CARLS
      "3830", // PARK PLAZA HOTEL
      "3831", // WALDORF
      "3832", // CURIO BY HILTON
      "3833", // CANOPY HOTELS
      "3834", // BAYMONT INN AND SUIT
      "3835", // DOLCE HOTELS AND RES
      "3836", // HAWTHORN SUITES BY W
      "3837", // HOSHINO RESORTS
      "3838", // KIMPTON HOTELS
      "3839", // KYORITSU HOTELS
      "7011", // LODGING HOTELS, MOTE
      "7210", // CLEANING GARMENT AND
      "7211", // LAUNDRY SERVICES FAM
      "7216", // DRY CLEANERS
    ]),
  },
  miscLodging: {
    ID: "30012",
    code: "miscLodging",
    name: "Travel Agencies, Rentals, & Non-Hotel Lodging",
    mccs: buildMCCMap([
      "4722", // TRAVEL AGENCIES AND
      "6513", // REAL ESTATE AGENTS &
      "7012", // TIMESHARES
      "7032", // RECREATIONAL AND SPO
      "7033", // CAMPGROUNDS AND TRAI
    ]),
  },
  carRentals: {
    ID: "30004",
    code: "carRentals",
    name: "Car Rental Services", // Corpay PDF:  T & E Group, Rental
    mccs: buildMCCMap([
      "3351", // AFFILIATED AUTO RENT
      "3352", // AMERICAN INTERNATION
      "3353", // BROOKS RENT A CAR
      "3354", // ACTION AUTO RENTAL
      "3355", // SIXT CAR RENTAL
      "3357", // HERTZ CORPORATION
      "3359", // PAYLESS CAR RENTAL
      "3360", // SNAPPY CAR RENTAL
      "3361", // AIRWAYS RENTACAR
      "3362", // ALTRA AUTO RENTAL
      "3364", // AGENCY RENTACAR
      "3366", // BUDGET RENTACAR
      "3368", // HOLIDAY RENTACAR
      "3370", // RENT A WRECK
      "3374", // ACCENT RENT-A-CAR
      "3376", // AJAX RENTACAR
      "3380", // TRIANGLE RENT A CAR
      "3381", // EUROP CAR
      "3385", // TROPICAL RENTACAR
      "3386", // SHOWCASE RENTAL CARS
      "3387", // ALAMO RENTACAR / VAN
      "3388", // MERCHANTS RENT A CAR
      "3389", // AVIS RENT A CAR
      "3390", // DOLLAR RENT A CAR
      "3391", // EUROPE BY CAR
      "3393", // NATIONAL CAR RENTAL
      "3394", // KEMWELL GROUP RENTAC
      "3395", // THRIFTY RENTACAR
      "3396", // TILDEN RENTACAR
      "3398", // ECONO CAR RENTACAR
      "3400", // AUTO HOST CAR RENTAL
      "3405", // ENTERPRISE RENTACAR
      "3409", // GENERAL RENTACAR
      "3412", // A1 RENTACAR
      "3420", // ANSA INTERNATIONAL
      "3421", // ALLSTATE RENTACAR
      "3423", // AVCAR RENTACAR
      "3425", // AUTOMATE RENTACAR
      "3427", // AVON RENTACAR
      "3428", // CAREY RENTACAR
      "3429", // INSURANCE RENTACAR
      "3430", // MAJOR RENTACAR
      "3431", // REPLACEMENT RENTACAR
      "3432", // RESERVE RENTACAR
      "3433", // UGLY DUCKLING RENTAC
      "3434", // USA RENTACAR
      "3435", // VALUE RENTACAR
      "3436", // AUTOHANSA RENTACAR
      "3438", // INTERENT RENTACAR
      "3439", // MILLEVILLE RENTACAR
      "3441", // ADVANTAGE RENTACAR
      "7512", // MERCHANTS RENT A CAR
    ]),
  },
  airline: {
    ID: "30005",
    code: "airline",
    name: "Airlines & Air Travel Services", // Corpay PDF: T & E Group, Airline
    mccs: buildMCCMap([
      "3000", // UNITED AIRLINES
      "3001", // AMERICAN AIRLINES
      "3002", // PAN AMERICAN-PAN AM
      "3003", // EUROFLY-EUROFLY
      "3004", // DRAGONAIR
      "3005", // BRITISH AIRWAYS-BRIT
      "3006", // JAPAN AIR LINES
      "3007", // AIR FRANCE
      "3008", // LUFTHANSA
      "3009", // AIR CANADA - AIR CAN
      "3010", // ROYAL DUTCH AIRLINES
      "3011", // AEROFLOT
      "3012", // QANTAS
      "3013", // ALITALIA
      "3014", // SAUDI ARABIAN AIRLIN
      "3015", // SWISS INTERNATIONAL
      "3016", // SCANDINAVIAN AIRLINE
      "3017", // SOUTH AFRICAN AIRWAY
      "3018", // VARIG (BRAZIL)
      "3019", // EASTERN AIRLINE
      "3020", // AIR INDIA
      "3021", // AIR ALGERIE
      "3022", // PHILIPPINE AIRLINES-
      "3023", // MEXICANA
      "3024", // PAKISTAN INTERNATION
      "3025", // AIR NEW ZEALAND
      "3026", // EMIRATES AIRLINES
      "3027", // UNION DE TRANSPORTS
      "3028", // KM MALTA AIRLINES
      "3029", // SN BRUSSELS AIRLINES
      "3030", // AEROLINEAS ARGENTINA
      "3031", // OLYMPIC AIRWAYS
      "3032", // EL AL
      "3033", // ANSETT AIRLINES
      "3034", // ETIHADAIR
      "3035", // TAP (PORTUGAL)
      "3036", // VASP (BRAZIL)
      "3037", // EGYPTAIR
      "3038", // KUWAIT AIRWAYS
      "3039", // AVIANCA
      "3040", // GULF AIR (BAHRAIN
      "3041", // BALKAN-BULGARIAN AIR
      "3042", // FINNAIR
      "3043", // AER LINGUS
      "3044", // AIR LANKA
      "3045", // NIGERIA AIRWAYS
      "3046", // CRUZERIO DO SUL (BRA
      "3047", // TURKISH AIRLINES
      "3048", // ROYAL AIR MAROC
      "3049", // TUNIS AIR
      "3050", // ICELANDAIR
      "3051", // AUSTRIAN AIRLINES
      "3052", // LAN AIRLINES--LAN AI
      "3053", // AVIACO (SPAIN)
      "3054", // LADECO (CHILE)
      "3055", // LAB (BOLIVIA)
      "3056", // JET AIR
      "3057", // VIRGIN AIR
      "3058", // DELTA
      "3059", // DBA AIRLINES--DBA AI
      "3060", // NORTHWEST AIRLINES
      "3061", // CONTINENTAL
      "3062", // HAPAG-LLOYD EXPRESS-
      "3063", // U.S. AIR
      "3064", // ADRIA AIRWAYS - ADRI
      "3065", // AIR INTER
      "3066", // SOUTHWEST AIRLINES
      "3067", // VANGUARD AIRLINES
      "3068", // AIR ASTANA--AIRSTANA
      "3069", // SUN COUNTRY AIRLINES
      "3071", // AIR BRITISH COLUMBIA
      "3072", // CEBU PACIFIC--CEBU P
      "3075", // SINGAPORE AIRLINES
      "3076", // AEROMEXICO
      "3077", // THAI AIRWAYS
      "3078", // CHINA AIRLINES
      "3079", // JETSTAR AIRWAYS - JE
      "3080", // SWOOP INC
      "3082", // KOREAN AIRLINES
      "3083", // AIR AFRIQUE-AIR AFRI
      "3084", // EVA AIRWAYS
      "3085", // MIDWEST EXPRESS AIRL
      "3087", // METRO AIRLINES
      "3088", // CROATIA AIR-CROATIA
      "3089", // TRANSAERO
      "3090", // UNI AIRWAYS
      "3094", // ZAMBIA AIRWAYS
      "3095", // WARDAIR (CANADA)
      "3096", // AIR ZIMBABWE
      "3097", // SPANAIR
      "3098", // ASIANA AIRLINES-ASIA
      "3099", // CATHAY PACIFIC
      "3100", // MALAYSIAN AIRLINE SY
      "3102", // IBERIA
      "3103", // GARUDA (INDONESIA)
      "3106", // BRAATHENS S.A.F.E. (
      "3111", // BRITISH MIDLAND
      "3112", // WINDWARD ISLAND
      "3117", // VENEZOLANA INTERNATI
      "3125", // TAN AIRLINES
      "3127", // TACA INTERNATIONAL
      "3129", // SURINAM AIRWAYS
      "3130", // SUNWORLD INTERNATION
      "3131", // VLM AIRLINES - VLM
      "3132", // FRONTIER AIRLINES-FR
      "3135", // SUDAN AIRWAYS
      "3136", // QATAR AIRWAYS
      "3144", // VIRGIN ATLANTIC
      "3146", // LUXAIR
      "3148", // AIR LITTORAL, S.A. (
      "3151", // AIR ZAIRE
      "3156", // GO FLY LTD. (GOFLY)
      "3159", // PROVINCETOWN-BOSTON
      "3161", // ALL NIPPON AIRWAYS
      "3164", // NORONTAIR
      "3167", // AERO CONTINENTE-AERO
      "3168", // HAINAN AIRLINES
      "3169", // RIYADH AIR
      "3171", // CANADIAN AIRLINES
      "3172", // NATION AIR
      "3174", // JETBLUE AIRWAYS (JET
      "3175", // MIDDLE EAST AIR
      "3177", // AIRTRAN AIRWAYS-AIRT
      "3178", // MESA AIR
      "3180", // WESTJET AIRLINES WES
      "3181", // MALEV HUNGARIAN AIRL
      "3182", // LOT - POLISH AIRLINE
      "3183", // OMAN AVIATION SERVIC
      "3184", // LIAT
      "3185", // LAV LINEA AEROPOSTAL
      "3186", // BRAATHENS REGIONAL A
      "3187", // LACSA (COSTA RICA)
      "3188", // VIRGIN EXPRESS VIR E
      "3190", // JUGOSLAV AIR
      "3191", // ISLAND AIRLINES
      "3193", // INDIAN AIRLINES
      "3196", // HAWAIIAN AIR
      "3197", // HAVASU AIRLINES
      "3200", // GUYANA AIRWAYS
      "3204", // FREEDOM AIRLINES
      "3206", // CHINA EASTERN AIRLIN
      "3211", // NORWEGIAN AIR SHUTTL
      "3212", // DOMINICANA DE AVIACI
      "3213", // BRAATHENS REGIONAL A
      "3217", // CSA CESKOSLOVENSKE A
      "3219", // COMPANIA PANAMENA DE
      "3220", // COMPANIA FAUCETT
      "3221", // TRANSPORTES AEROS MI
      "3222", // COMMAND AIRWAYS
      "3226", // SKYWAYS-SKYWAYS
      "3228", // CAYMAN AIRWAYS-CAYMA
      "3229", // SAETA(SOCIEDAD ECUAT
      "3231", // SAHSA (SERVICIO AERO
      "3234", // CARIBBEAN AIRLINES--
      "3236", // MALMO AVIATION-MALMO (Note: this should be: AIR ARABIA AIRLINE-A)
      "3239", // BAR HARBOR AIRLINES
      "3240", // BAHAMASAIR
      "3241", // AVIATECA (GUATEMALA)
      "3242", // AVENSA
      "3243", // AUSTRIAN AIR SERVICE
      "3245", // EASYJET-EASYJET
      "3246", // RYANAIR-RYANAIR
      "3247", // GOL AIRLINES GOL
      "3248", // TAM AIRLINES TAM
      "3252", // ALM ANTILEAN AIRLINE
      "3253", // AMERICA WEST
      "3256", // ALASKA AIRLINES INC.
      "3260", // SPIRIT AIRLINES - SP
      "3261", // AIR CHINA
      "3263", // AERO SERVICIO CARABO
      "3266", // AIR SEYCHELLES
      "3267", // AIR PANAMA INTERNATI
      "3280", // AIR JAMAICA
      "3282", // AIR DJIBOUTI
      "3285", // AERO PERU
      "3286", // AERO. NICARAGUENSES
      "3287", // AERO COACH AVIATION
      "3292", // CYPRUS AIRWAYS
      "3293", // ECUATORIANA
      "3294", // ETHIOPIAN AIRLINES
      "3295", // KENYA AIRWAYS
      "3296", // AIR BERLIN--AIRBERLI
      "3297", // TAROM ROMANIAN AIR T
      "3298", // AIR MAURITIUS
      "3299", // WIDEROES FLYVESEKSKA
      "3300", // AZUL BRAZILIAN AIRLI
      "3301", // WIZZ AIRLINES
      "3302", // FLYBE LTD
      "3303", // TIGERAIR
      "3308", // CHINA SOUTHERN - CSA
      "4511", // AIR CARRIERS, AIRLIN
      // "Fly Dubai" is in the Mastercard list but Corpay assures us the MCC would be blocked (via omission).
      // Leaving it enabled here because their assurances were not convincing.
      "3070",
      // "Xiamen Airlines" is not in Corpay spreadsheet but they are in the process of adding it
      "3081",
      // "Hainan Airlines" is not in Corpay spreadsheet but they are in the process of adding it
      "3168",
    ]),
  },
  miscTransportation: {
    ID: "30006",
    code: "miscTransportation",
    name: "Ground Transport & Services", // Corpay PDF: T & E Group, Misc. T
    mccs: buildMCCMap([
      "4011", // RAILROADS
      "4111", // TRANSPORTATION COMMU
      "4112", // PASSENGER RAILWAYS
      "4119", // AMBULANCE SERVICES
      "4121", // LIMOUSINES AND TAXIC
      "4131", // BUS LINES
      "4411", // CRUISE LINES
      "4784", // BRIDGE AND ROAD FEES
      "5552", // ELECTRIC VEHICLE CHA
      "7375", // INFORMATION RETRIEVA
      "7523", // AUTOMOBILE PARKING L
      "8675", // ASSOCIATIONS, AUTOMO
    ]),
  },
  restaurants: {
    ID: "30007",
    code: "restaurants",
    name: "Dining & Food Services", // Corpay PDF: T & E Group, Restaurant
    mccs: buildMCCMap([
      "5811", // CATERERS
      "5812", // EATING PLACES, RESTA
      "5813", // BARS, COCKTAIL LOUNG
      "5814", // FAST FOOD RESTAURANT
    ]),
  },
  businessServices: {
    ID: "30008",
    code: "businessServices",
    name: "Business Services & Professional Solutions", // Corpay PDF: Business Services Group
    mccs: buildMCCMap([
      "2791", // TYPESETTING PLATE MA
      "4215", // COURIER SERVICES AIR
      "4816", // COMPUTER NETWORK/INF
      "5021", // OFFICE AND COMMERCIA
      "5044", // OFFICE PHOTOGRAPHIC
      "5045", // COMPUTERS COMPUTER P
      "5111", // STATIONERY OFFICE SU
      "5192", // BOOKS PERIODICALS AN
      "5300", // WHOLESALE CLUBS
      "5734", // COMPUTER SOFTWARE ST
      "5942", // BOOK STORES
      "5943", // OFFICE SCHOOL SUPPLY
      "5978", // TYPEWRITER STORES RE
      "7276", // TAX PREPARATION SERV
      "7278", // BUYING/SHOPPING CLUB
      "7311", // ADVERTISING SERVICES
      "7332", // BLUEPRINTING AND PHO
      "7333", // COMMERCIAL ART GRAPH
      "7338", // QUICK COPY REPRODUCT
      "7339", // STENOGRAPHIC AND SEC
      "7349", // CLEANING AND MAINTEN
      "7361", // EMPLOYMENT AGENCIES
      "7372", // COMPUTER PROGRAMMING
      "7379", // COMPUTER MAINTENANCE
      "7392", // CONSULTING MANAGEMEN
      "7394", // EQUIPMENT RENTAL LEA
      "7399", // BUSINESS SERVICES NO
      "8699", // ORGANIZATIONS MEMBER
      "8931", // ACCOUNTING AUDITING
      "8999", // PROFESSIONAL SERVICE
      "9402", // POSTAL SERVICES-GOVE
    ]),
  },
  financialServices: {
    ID: "30009",
    code: "financialServices",
    name: "Financial Services & Institutions", // Corpay PDF: Financial Group
    mccs: buildMCCMap([
      "1908", // BANK CHARGES
      "6010", // MEMBER FINANCIAL INS
      "6011", // MEMBER FINANCIAL INS
      "6012", // MEMBER FINANCIAL INS
      "6022", // FINANCIAL INSTITUTIO
      "6023", // STATE BANKS (RCL INT
      "6025", // NATIONAL BANKS (RCL
      "6026", // NATIONAL BANKS NON F
      "6028", // UNICORPORATED PRIVAT
      "6050", // QUASI CASH-MEMBER FI
      "6211", // SECURITIES BROKERS/D
      "6536", // MASTERCARD MONEYSEND
      "6537", // MASTERCARD <ONEYSEND
      "6538", // MONEYSEND FUNDING
      "6540", // POI FUNDING TRANSACT
      "9702", // GCAS EMERGENCY SERVI
      "9950", // INTRA COMPANY PURCHA
    ]),
  },
  legalAndInsurance: {
    ID: "30010",
    code: "legalAndInsurance",
    name: "Legal & Insurance Services", // Corpay PDF: Legal, Insurance Group
    mccs: buildMCCMap([
      "5960", // DIRECT MARKETING  IN
      "6300", // INSURANCE SALES, UND
      "6381", // INSURANCE PREMIUMS
      "6399", // INSURANCE CARRIERS N
      "8111", // ATTORNEYS LEGAL SERV
      "9211", // COURT COSTS INCLUDIN
      "9222", // FINES
      "9223", // BAIL AND BOND PAYMEN
      "9311", // TAX PAYMENTS
      "9399", // GOVERNMENT SERVICES
    ]),
  },
  medical: {
    ID: "30011",
    code: "medical",
    name: "Health & Medical Services", // Corpay PDF: Medical Group
    mccs: buildMCCMap([
      "5047", // DENTAL/LABORATORY/ME
      "5122", // DRUGS, DRUG PROPRIET
      "5912", // DRUG STORES PHARMACI
      "5975", // HEARING AIDS SALES S
      "5976", // ORTHOPEDIC GOODS ART
      "7277", // DEBT, MARRIAGE, PERS
      "8011", // DOCTORS (NOT ELSEWHE
      "8021", // DENTISTS, ORTHODONTI
      "8031", // OSTEOPATHIC PHYSICIA
      "8041", // CHIROPRACTORS
      "8042", // OPTOMETRISTS, OPHTHA
      "8043", // OPTICIANS, OPTICAL G
      "8049", // CHIROPODISTS, PODIAT
      "8050", // NURSING AND PERSONAL
      "8062", // HOSPITALS
      "8071", // DENTAL AND MEDICAL L
      "8099", // HEALTH PRACTITIONERS
    ]),
  },
  misc: {
    ID: "30020",
    code: "misc",
    name: "Specialty Retail & Services", // Corpay PDF: Miscellaneous Group
    mccs: buildMCCMap([
      "0742", // VETERINARY SERVICES
      "0780", // HORTICULTURAL AND LA
      "1520", // GENERAL CONTRACTORS
      "1711", // AIR CONDITIONING HEA
      "1731", // ELECTRICAL CONTRACTO
      "1740", // INSULATION MASONRY P
      "1750", // CARPENTRY CONTRACTOR
      "1761", // ROOFING AND SIDING S
      "1771", // CONCRETE WORK CONTAC
      "1799", // CONTRACTORS SPECIAL
      "2741", // MISCELLANEOUS PUBLIS
      "2842", // SPECIALTY CLEANING P
      "4214", // MOTOR FREIGHT CARRIE
      "4225", // PUBLIC WAREHOUSING
      "4457", // BOAT LEASES AND BOAT
      "4789", // TRANSPORTATION SERVI
      "4812", // TELECOMMUNICATION EQ
      "4813", // KEYENTER TELECOM MER
      "4814", // TELECOMMUNICATIONS S
      "4819", // TELECOMMUNICATIONS
      "4821", // TELEGRAPH SERVICES
      "4829", // MONEY TRANSFER
      "4899", // CABLE AND OTHER PAY
      "4900", // UTILITIES ELECTRIC G
      "5039", // CONSTRUCTION MATERIA
      "5046", // COMMERCIAL EQUIPMENT
      "5051", // METAL SERVICE CENTER
      "5065", // ELECTRICAL PARTS AND
      "5072", // HARDWARE EQUIPMENT A
      "5074", // PLUMBING AND HEATING
      "5085", // INDUSTRIAL SUPPLIES
      "5094", // PRECIOUS STONES AND
      "5099", // DURABLE GOODS  NOT E
      "5131", // PIECE GOODS, NOTIONS
      "5137", // MENS WOMENS AND CHIL
      "5139", // COMMERCIAL FOOTWEAR
      "5169", // CHEMICALS AND ALLIED
      "5193", // FLORISTS SUPPLIES NU
      "5198", // PAINTS VARNISHES AND
      "5199", // NONDURABLE GOODS  NO
      "5200", // HOME SUPPLY WAREHOUS
      "5211", // BUILDING MATERIALS L
      "5231", // GLASS PAINT WALLPAPE
      "5251", // HARDWARE STORES
      "5261", // LAWN AND GARDEN SUPP
      "5271", // MOBILE HOME DEALERS
      "5309", // DUTY FREE STORES
      "5310", // DISCOUNT STORES
      "5311", // DEPARTMENT STORES
      "5331", // VARIETY STORES
      "5399", // MISCELLANEOUS GENERA
      "5411", // GROCERY STORES SUPER
      "5422", // FREEZER LOCKER MEAT
      "5441", // CANDY NUT CONFECTION
      "5451", // DAIRY PRODUCTS STORE
      "5462", // BAKERIES
      "5551", // BOAT DEALERS
      "5561", // CAMPER DEALERS RECRE
      "5571", // MOTORCYCLE SHOPS AND
      "5592", // MOTOR HOME DEALERS
      "5598", // SNOWMOBILE DEALERS
      "5611", // MENS AND BOYS CLOTHI
      "5621", // WOMENS READY TO WEAR
      "5631", // WOMENS ACCESSORY AND
      "5641", // CHILDRENS AND INFANT
      "5651", // FAMILY CLOTHING STOR
      "5655", // SPORTS APPAREL RIDIN
      "5661", // SHOE STORES
      "5681", // FURRIERS AND FUR SHO
      "5691", // MENS AND WOMENS CLOT
      "5697", // ALTERATIONS MENDING
      "5698", // WIG AND TOUPEE SHOPS
      "5699", // ACCESSORY AND APPARE
      "5712", // EQUIPMENT FURNITURE
      "5713", // FLOOR COVERING STORE
      "5714", // DRAPERY UPHOLSTERY A
      "5718", // FIREPLACE FIREPLACE
      "5719", // MISCELLANEOUS HOUSE
      "5722", // HOUSEHOLD APPLIANCE
      "5732", // ELECTRONICS SALES
      "5733", // MUSIC STORES
      "5735", // RECORD SHOPS
      "5815", // DIGITAL GOODS-AUDIOV
      "5816", // DIGITAL GOODS-GAMES
      "5817", // DIGITAL GOODS-SOFTWA
      "5818", // DIGITAL GOODS-MULTI
      "5921", // PACKAGE STORES BEER
      "5931", // SECOND HAND STORES U
      "5932", // ANTIQUE SHOPS  SALES
      "5933", // PAWN SHOPS
      "5937", // ANTIQUE REPRODUCTION
      "5940", // BICYCLE SHOPS SALES
      "5941", // SPORTING GOODS STORE
      "5944", // CLOCK JEWELRY WATCH
      "5945", // GAME TOY AND HOBBY S
      "5946", // CAMERA AND PHOTOGRAP
      "5947", // CARD GIFT NOVELTY AN
      "5948", // LEATHER GOODS AND LU
      "5949", // FABRIC NEEDLEWORK PI
      "5950", // CRYSTAL AND GLASSWAR
      "5961", // THE DESERT SUN
      "5962", // TELEMARKETING  TRAVE
      "5963", // DOOR-TO-DOOR SALES
      "5964", // DIRECT MARKETING - C
      "5965", // DIRECT MARKETING  CO
      "5966", // TELEMARKETING MERCHA
      "5967", // DIRECT MARKETING - I
      "5968", // DIRECT MARKETING CON
      "5969", // DIRECT MARKETING - O
      "5970", // ARTIST SUPPLY STORES
      "5971", // ART DEALERS AND GALL
      "5972", // STAMP AND COIN STORE
      "5973", // RELIGIOUS GOODS STOR
      "5977", // COSMETIC STORES
      "5992", // FLORISTS
      "5993", // CIGAR STORES AND STA
      "5994", // NEWS STANDS
      "5995", // PET SHOPS PET FOOD A
      "5996", // SWIMMING POOLS SALES
      "5997", // ELECTRIC RAZOR STORE
      "5998", // TENT AND AWNING SHOP
      "5999", // MISCELLANEOUS AND SP
      "6051", // QUASI CASH-MERCHANT
      "6531", // PAYMENT SERVICE PROV
      "6532", // PAYMENT SERVICE PROV
      "6533", // PAYMENT SERVICE PROV
      "7217", // CARPET AND UPHOLSTER
      "7221", // PHOTOGRAPHIC STUDIOS
      "7230", // BARBER AND BEAUTY SH
      "7251", // HAT CLEANING SHOPS,
      "7261", // FUNERAL SERVICE AND
      "7273", // DATING AND ESCORT SE
      "7296", // CLOTHING RENTAL  COS
      "7297", // MASSAGE PARLORS
      "7298", // HEALTH AND BEAUTY SP
      "7299", // OTHER SERVICES (NOT
      "7321", // CONSUMER CREDIT REPO
      "7342", // EXTERMINATING AND DI
      "7393", // DETECTIVE AGENCIES P
      "7395", // PHOTO DEVELOPING PHO
      "7519", // MOTOR HOME AND RECRE
      "7622", // ELECTRONIC REPAIR SH
      "7623", // AIR CONDITIONING AND
      "7629", // APPLIANCE REPAIR SHO
      "7631", // CLOCK JEWELRY AND WA
      "7641", // FURNITURE REUPHOLSTE
      "7829", // MOTION PICTURE AND V
      "7832", // MOTION PICTURE THEAT
      "7841", // VIDEO TAPE RENTAL ST
      "7911", // DANCE HALLS, SCHOOLS
      "7922", // THEATRICAL PRODUCERS
      "7929", // BANDS ORCHESTRAS AND
      "7932", // BILLIARD AND POOL ES
      "7933", // BOWLING ALLEYS
      "7941", // ATHLETIC FIELDS, COM
      "7991", // TOURIST ATTRACTIONS
      "7992", // GOLF COURSES, PUBLIC
      "7993", // VIDEO AMUSEMENT GAME
      "7994", // VIDEO GAME ARCADES/E
      "7996", // AMUSEMENT PARKS CARN
      "7997", // CLUBS COUNTRY CLUBS,
      "7998", // AQUARIUMS DOLPHINARI
      "7999", // RECREATION SERVICES
      "8211", // SCHOOLS, ELEMENTARY
      "8220", // COLLEGES UNIVERSITIE
      "8241", // SCHOOLS CORRESPONDEN
      "8244", // SCHOOLS BUSINESS AND
      "8249", // SCHOOLS TRADE AND VO
      "8299", // SCHOOLS AND EDUCATIO
      "8351", // CHILD CARE SERVICES
      "8398", // ORGANIZATIONS CHARIT
      "8641", // ASSOCIATIONS CIVIC,
      "8651", // ORGANIZATIONS, POLIT
      "8661", // ORGANIZATIONS, RELIG
      "8734", // TESTING LABORATORIES
      "8911", // ARCHITECTURAL ENGINE
      "9401", // FOOD STAMPS
      "9405", // INTRA GOVERNMENT PUR
      "9751", // U.K. SUPERMARKETS, E
    ]),
  },
};
