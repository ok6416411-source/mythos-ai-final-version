import Foundation

/// Alle Übungen. Die Leitern (ladder) sind die Progressionen jeder Säule, von leicht nach schwer.
enum Catalog {
    // MARK: Drücken
    static let push: [Exercise] = [
        Exercise("wall_pushup", "Wand-Liegestütze", .push, base: 12, motion: .wallPush, test: 20,
                 cues: ["Hände schulterbreit an die Wand", "Körper bleibt ein Brett", "Brust bis kurz vor die Wand"]),
        Exercise("incline_pushup", "Erhöhte Liegestütze", .push, base: 10, motion: .inclinePush, test: 15,
                 cues: ["Hände auf Tisch, Sofa oder Bank", "Bauch und Po fest", "Ellbogen etwa 45° vom Körper"]),
        Exercise("knee_pushup", "Knie-Liegestütze", .push, base: 10, motion: .kneePush, test: 15,
                 cues: ["Knie, Hüfte und Kopf in einer Linie", "Brust fast bis zum Boden", "Kraftvoll hochdrücken"]),
        Exercise("pushup", "Liegestütze", .push, base: 8, motion: .pushup, test: 15,
                 cues: ["Körper wie ein Brett – Hüfte nicht durchhängen lassen", "Brust berührt fast den Boden", "Ellbogen nah am Körper"]),
        Exercise("wide_pushup", "Breite Liegestütze", .push, base: 10, motion: .pushup, test: 18,
                 cues: ["Hände deutlich breiter als die Schultern", "Fokus auf die Brust", "Langsam runter, schnell hoch"]),
        Exercise("diamond_pushup", "Diamant-Liegestütze", .push, base: 6, motion: .pushup, test: 12,
                 cues: ["Daumen und Zeigefinger bilden ein Dreieck", "Ellbogen eng – das trifft den Trizeps", "Bauch fest"]),
        Exercise("decline_pushup", "Decline-Liegestütze", .push, base: 8, motion: .declinePush, test: 14,
                 cues: ["Füße auf Stuhl oder Sofa", "Trifft die obere Brust", "Kopf in Verlängerung der Wirbelsäule"]),
        Exercise("archer_pushup", "Archer-Liegestütze", .push, base: 4, perSide: true, motion: .pushup, test: 8,
                 cues: ["Sehr breite Hände", "Gewicht auf einen Arm verlagern", "Der andere Arm bleibt gestreckt"]),
        Exercise("pseudo_planche", "Pseudo-Planche-Liegestütze", .push, base: 6, motion: .pushup, test: 10,
                 cues: ["Hände auf Hüfthöhe, Finger nach außen", "Schultern weit vor die Hände", "Für echte Calisthenics-Kraft"]),
        Exercise("clap_pushup", "Klatsch-Liegestütze", .push, base: 5, motion: .pushup, test: 10,
                 cues: ["Explosiv hochdrücken", "Kurz klatschen", "Weich mit gebeugten Armen landen"]),
    ]

    // MARK: Ziehen (ohne Stange)
    static let pullFloor: [Exercise] = [
        Exercise("superman", "Superman", .pull, .seconds, base: 20, motion: .superman, test: 40,
                 cues: ["Auf den Bauch legen", "Arme und Beine gleichzeitig anheben", "Schulterblätter zusammenziehen"]),
        Exercise("ytw", "Y-T-W-Heben", .pull, base: 8, motion: .superman, test: 14,
                 cues: ["Bauchlage, Daumen nach oben", "Arme als Y, dann T, dann W", "Langsam und kontrolliert"]),
        Exercise("table_row_bent", "Tisch-Rudern (Knie gebeugt)", .pull, base: 8, motion: .row, test: 14,
                 cues: ["Nur unter einem SEHR stabilen Tisch", "Kante greifen, Füße aufgestellt", "Brust zur Kante ziehen"]),
        Exercise("table_row", "Tisch-Rudern", .pull, base: 8, motion: .row, test: 15,
                 cues: ["Beine gestreckt, Körper gerade", "Schulterblätter zuerst zusammen", "Langsam ablassen"]),
        Exercise("table_row_slow", "Tisch-Rudern langsam (3 s runter)", .pull, base: 8, motion: .row, test: 15,
                 cues: ["Explosiv hoch", "3 Sekunden ablassen", "Oben 1 Sekunde halten"]),
    ]

    // MARK: Ziehen (mit Stange oder Sprossenwand)
    // Weg zum Klimmzug: Hängen → Schulterblätter → Australische → Negative → (Band) → Klimmzug → Volumen.
    static let pullBar: [Exercise] = [
        Exercise("dead_hang", "Hängen an der Stange", .pull, .seconds, base: 25, motion: .hang, needs: .bar, test: 40,
                 areas: [.forearms, .back, .shoulders],
                 cues: ["Schulterbreit greifen, Daumen um die Stange", "Schultern aktiv runter – nicht in die Ohren hängen", "Griffkraft ist die Basis für jeden Klimmzug"]),
        Exercise("scap_pull", "Schulterblatt-Klimmzüge", .pull, base: 10, motion: .hang, needs: .bar, test: 15,
                 cues: ["Arme bleiben gestreckt", "Nur die Schulterblätter nach unten ziehen – Brust leicht raus", "Oben 1 Sekunde halten"]),
        Exercise("aus_row", "Australische Klimmzüge", .pull, base: 10, motion: .row, needs: .bar, test: 15,
                 cues: ["Stange auf Hüfthöhe, Körper schräg darunter", "Brust zur Stange, Ellbogen eng", "Körper bleibt ein Brett"]),
        Exercise("neg_pullup", "Negative Klimmzüge (5 s runter)", .pull, base: 5, motion: .pullup, needs: .bar, test: 6,
                 cues: ["Hochspringen oder vom Stuhl hochsteigen", "5 Sekunden ganz langsam ablassen", "Nur runter zählt – das baut den Klimmzug am schnellsten"]),
        Exercise("band_pullup", "Klimmzüge mit Band", .pull, base: 6, motion: .pullup, needs: .band, test: 10,
                 cues: ["Band über die Stange, Fuß oder Knie hinein", "Kinn über die Stange", "Langsam ablassen"]),
        Exercise("chinup", "Chin-ups (Untergriff)", .pull, base: 4, motion: .pullup, needs: .bar, test: 6,
                 areas: [.back, .arms, .forearms],
                 cues: ["Handflächen zu dir – der Bizeps hilft mit", "Kinn über die Stange", "Ganz ablassen, kein Schwung"]),
        Exercise("pullup", "Klimmzüge", .pull, base: 5, motion: .pullup, needs: .bar, test: 8,
                 cues: ["Obergriff, schulterbreit", "Ellbogen in die Hosentaschen ziehen", "Kein Schwung, ganz runter"]),
        Exercise("pullup_volume", "Klimmzug-Leiter", .pull, base: 7, motion: .pullup, needs: .bar, test: 10,
                 cues: ["Saubere Sätze, 1–2 Wiederholungen vor dem Versagen aufhören", "Ziel: 10 am Stück", "Oben Brust raus, unten ganz strecken"]),
        Exercise("pullup_wide", "Breite Klimmzüge", .pull, base: 6, motion: .pullup, needs: .bar, test: 12,
                 cues: ["Weiter als schulterbreit", "Brust zur Stange", "Für den V-Rücken"]),
        Exercise("lsit_pullup", "L-Sit-Klimmzüge", .pull, base: 5, motion: .pullup, needs: .bar, test: 10,
                 areas: [.back, .arms, .core],
                 cues: ["Beine waagerecht halten", "Volle Spannung im Bauch", "Sauber hoch und runter"]),
        Exercise("archer_pullup", "Archer-Klimmzüge", .pull, base: 3, perSide: true, motion: .pullup, needs: .bar, test: 6,
                 cues: ["Sehr breit greifen", "Zu einer Hand ziehen, anderer Arm gestreckt", "Der Weg zum einarmigen Klimmzug"]),
    ]

    // MARK: Körperspannung
    static let core: [Exercise] = [
        Exercise("knee_plank", "Knie-Plank", .core, .seconds, base: 20, motion: .plank, test: 40,
                 cues: ["Unterarme unter den Schultern", "Knie am Boden, Po nicht hoch", "Bauchnabel einziehen"]),
        Exercise("plank", "Unterarmstütz (Plank)", .core, .seconds, base: 30, motion: .plank, test: 60,
                 cues: ["Körper wie ein Brett", "Po anspannen", "Nicht die Luft anhalten"]),
        Exercise("dead_bug", "Dead Bug", .core, base: 10, motion: .deadBug, test: 20,
                 cues: ["Rücken bleibt am Boden", "Gegengleich Arm und Bein strecken", "Langsam"]),
        Exercise("side_plank", "Seitstütz", .core, .seconds, base: 20, perSide: true, motion: .sidePlank, test: 40,
                 cues: ["Ellbogen unter der Schulter", "Hüfte hoch", "Körper gerade"]),
        Exercise("leg_raise", "Beinheben liegend", .core, base: 10, motion: .legRaise, test: 18,
                 cues: ["Hände unter den Po", "Beine gestreckt hoch", "Unten nicht ablegen"]),
        Exercise("hollow_tuck", "Hollow Hold (gebeugt)", .core, .seconds, base: 20, motion: .hollow, test: 40,
                 cues: ["Unterer Rücken klebt am Boden", "Knie zur Brust, Schultern hoch", "Basis für das Sixpack"]),
        Exercise("hollow", "Hollow Hold", .core, .seconds, base: 20, motion: .hollow, test: 45,
                 cues: ["Arme über den Kopf, Beine gestreckt", "Rücken am Boden", "Je tiefer, desto schwerer"]),
        Exercise("hollow_rock", "Hollow Rocks", .core, base: 12, motion: .hollow, test: 25,
                 cues: ["Aus dem Hollow Hold", "Wie eine Banane schaukeln", "Form nicht verlieren"]),
        Exercise("tuck_lsit", "Tuck-L-Sit", .core, .seconds, base: 10, motion: .lsit, test: 20,
                 cues: ["Hände auf Boden oder zwei Stühle", "Po und Füße heben, Knie zur Brust", "Schultern runter"]),
        Exercise("hang_knee", "Hängendes Knieheben", .core, base: 10, motion: .hangKnee, needs: .bar, test: 15,
                 areas: [.core, .forearms],
                 cues: ["An Stange oder Sprossenwand hängen", "Knie zur Brust, Becken einrollen", "Nicht schaukeln"]),
        Exercise("hang_leg", "Hängendes Beinheben", .core, base: 8, motion: .hangKnee, needs: .bar, test: 12,
                 areas: [.core, .forearms],
                 cues: ["Beine gestreckt bis waagerecht", "Langsam ablassen", "Sixpack-Königsklasse"]),
        Exercise("dragon_neg", "Dragon-Flag-Negative", .core, base: 3, motion: .dragonFlag, test: 6,
                 cues: ["Auf Bank oder Boden, hinter dem Kopf festhalten", "Körper gestreckt langsam ablassen", "Die Königsübung für die Körperspannung"]),
    ]

    // MARK: Beine – Kraft
    static let legs: [Exercise] = [
        Exercise("chair_squat", "Kniebeuge zum Stuhl", .legs, base: 12, motion: .squat, test: 20,
                 cues: ["Po kurz am Stuhl antippen", "Knie zeigen nach außen", "Fersen bleiben unten"]),
        Exercise("squat", "Kniebeugen", .legs, base: 15, motion: .squat, test: 25,
                 cues: ["Brust raus, Blick nach vorn", "Hüfte unter Kniehöhe", "Durch die Fersen hochdrücken"]),
        Exercise("lunge", "Ausfallschritte", .legs, base: 10, perSide: true, motion: .lunge, test: 15,
                 cues: ["Großer Schritt nach vorn", "Hinteres Knie fast am Boden", "Oberkörper aufrecht"]),
        Exercise("bulgarian", "Bulgarische Kniebeuge", .legs, base: 8, perSide: true, motion: .lunge, test: 12,
                 cues: ["Hinterer Fuß auf Stuhl oder Sofa", "Vorderes Bein arbeitet", "Langsam runter"]),
        Exercise("pistol_box", "Pistol Squat zum Stuhl", .legs, base: 5, perSide: true, motion: .squat, test: 8,
                 cues: ["Auf einem Bein, anderes Bein nach vorn", "Kontrolliert auf den Stuhl setzen", "Ohne Schwung aufstehen"]),
        Exercise("shrimp", "Shrimp Squat", .legs, base: 5, perSide: true, motion: .lunge, test: 8,
                 cues: ["Hinteren Fuß greifen", "Knie sanft absetzen", "Fortgeschritten"]),
    ]

    // MARK: Beine – Sprung & Speed (Finisher)
    static let plyo: [Exercise] = [
        Exercise("jumping_jack", "Hampelmann", .legs, .seconds, base: 30, motion: .jumpingJack,
                 cues: ["Leicht auf den Fußballen", "Arme ganz nach oben", "Locker bleiben"]),
        Exercise("high_knees", "Skippings", .legs, .seconds, base: 20, motion: .highKnees,
                 cues: ["Knie bis Hüfthöhe", "Arme mitnehmen", "So schnell wie möglich"]),
        Exercise("squat_jump", "Sprung-Kniebeugen", .legs, base: 8, motion: .jump,
                 cues: ["Tief in die Hocke", "Explosiv hochspringen", "Leise landen"]),
        Exercise("broad_jump", "Weitsprünge", .legs, base: 6, motion: .jump,
                 cues: ["Arme schwungvoll mitnehmen", "So weit wie möglich", "Weich landen, neu ansetzen"]),
        Exercise("lunge_jump", "Ausfallschritt-Sprünge", .legs, base: 6, perSide: true, motion: .lunge,
                 cues: ["Aus dem Ausfallschritt springen", "In der Luft Beine wechseln", "Stabil landen"]),
        Exercise("tuck_jump", "Hocksprünge", .legs, base: 6, motion: .jump,
                 cues: ["Knie zur Brust ziehen", "Maximal hoch", "Kurze Bodenkontakte"]),
        Exercise("sprint_place", "Sprints auf der Stelle", .legs, .seconds, base: 15, motion: .highKnees,
                 cues: ["Vollgas", "Schnelle, kurze Schritte", "Arme pumpen"]),
    ]

    // MARK: Skills
    static let skill: [Exercise] = [
        Exercise("pike_hold", "Pike-Stütz", .skill, .seconds, base: 20, motion: .pike, test: 40,
                 cues: ["Hände und Füße am Boden, Po hoch", "Gewicht auf die Hände", "Kopf zwischen den Armen"]),
        Exercise("planche_lean", "Planche Lean", .skill, .seconds, base: 10, motion: .planche, test: 20,
                 areas: [.shoulders, .chest, .core],
                 cues: ["Liegestütz-Position, Finger leicht nach außen", "Schultern weit vor die Hände schieben", "Becken einrollen, Arme durchgestreckt"]),
        Exercise("frog_stand", "Frog Stand", .skill, .seconds, base: 8, motion: .frogStand, test: 20,
                 areas: [.shoulders, .forearms, .core],
                 cues: ["Hände schulterbreit, Finger gespreizt in den Boden krallen", "Knie auf die Ellbogen legen", "Langsam nach vorn kippen, bis die Füße abheben"]),
        Exercise("elbow_lever_lean", "Elbow-Lever-Vorstufe", .skill, .seconds, base: 10, motion: .elbowLever, test: 20,
                 areas: [.core, .arms, .forearms],
                 cues: ["Schritt 1 – Fundament: Finger nach hinten, wie ein Adler in den Boden krallen", "Schritt 2 – Ellbogen unter die Rippen in den Bauch", "Nach vorn lehnen, Füße bleiben noch am Boden"]),
        Exercise("elbow_lever", "Elbow Lever", .skill, .seconds, base: 3, motion: .elbowLever, test: 10,
                 areas: [.core, .arms, .forearms],
                 cues: ["Fundament: Finger nach hinten in den Boden krallen", "Ellbogen tief in den Bauch unter die Rippen", "Schritt 3 – Abheben: ganz langsam kippen wie eine Waage. 3 s, jeden Tag +1"]),
        Exercise("pike_pushup", "Pike-Liegestütze", .skill, base: 6, motion: .pike, test: 12,
                 cues: ["Aus dem Pike-Stütz", "Kopf vor die Hände senken", "Für starke Schultern"]),
        Exercise("wall_walk", "Wand-Hochlaufen", .skill, base: 3, motion: .handstand, test: 5,
                 cues: ["Füße die Wand hochlaufen", "Hände näher zur Wand", "Nur so weit, wie es sich sicher anfühlt"]),
        Exercise("wall_hs", "Handstand an der Wand", .skill, .seconds, base: 15, motion: .handstand, test: 40,
                 cues: ["Bauch zur Wand", "Arme durchgestreckt", "Körper lang machen"]),
        Exercise("hs_shoulder_tap", "Handstand-Schulter-Tippen", .skill, base: 4, perSide: true, motion: .handstand, test: 8,
                 cues: ["An der Wand", "Gewicht verlagern", "Kurz eine Schulter antippen"]),
    ]

    // MARK: Arme, Unterarme & Griff
    static let arms: [Exercise] = [
        Exercise("chin_hold", "Klimmzug oben halten", .pull, .seconds, base: 10, motion: .hang, needs: .bar,
                 areas: [.arms, .back, .forearms],
                 cues: ["Mit Sprung nach oben, Kinn über die Stange", "So lange halten wie möglich", "Bizeps brennt – genau richtig"]),
        Exercise("bar_curl", "Bizeps-Curls an der tiefen Stange", .pull, base: 10, motion: .row, needs: .bar,
                 areas: [.arms, .forearms],
                 cues: ["Untergriff, Körper schräg wie beim Australischen", "Nur die Arme beugen, Ellbogen bleiben vorn", "Stirn zur Stange ziehen"]),
        Exercise("towel_curl", "Handtuch-Curl (isometrisch)", .pull, .seconds, base: 20, motion: .stretch,
                 areas: [.arms, .forearms],
                 cues: ["Auf ein Handtuch stellen, Enden greifen", "Mit voller Kraft nach oben ziehen", "Ellbogen 90°, Bizeps anspannen"]),
        Exercise("tri_ext", "Trizeps-Strecker an der Tischkante", .push, base: 10, motion: .inclinePush,
                 areas: [.arms, .shoulders],
                 cues: ["Hände an eine stabile Kante, Körper schräg", "Nur die Ellbogen beugen – Stirn zu den Händen", "Mit dem Trizeps zurückdrücken"]),
        Exercise("neg_dip", "Negative Dips (4 s runter)", .push, base: 6, motion: .dip, needs: .dips,
                 areas: [.arms, .chest, .shoulders],
                 cues: ["Oben stützen, Schultern weg von den Ohren", "4 Sekunden ablassen", "Unten absteigen, oben neu starten"]),
        Exercise("grip_squeeze", "Unterarmtrainer drücken", .pull, base: 20, perSide: true, motion: .grip, needs: .grip,
                 areas: [.forearms],
                 cues: ["Ganz zusammendrücken", "Langsam öffnen", "Daumen arbeitet mit"]),
        Exercise("grip_hold", "Unterarmtrainer halten", .pull, .seconds, base: 15, perSide: true, motion: .grip, needs: .grip,
                 areas: [.forearms],
                 cues: ["Zusammendrücken und halten", "Nicht nachlassen", "Am Ende kurz ausschütteln"]),
        Exercise("finger_ext", "Finger öffnen gegen Gummiband", .pull, base: 20, motion: .grip,
                 areas: [.forearms],
                 cues: ["Haushaltsgummi um die Fingerspitzen", "Finger weit spreizen", "Ausgleich zu allem Greifen – schützt die Ellbogen"]),
        Exercise("fist_hold", "Fingerspitzen-Plank", .core, .seconds, base: 15, motion: .planche,
                 areas: [.forearms, .core],
                 cues: ["Hoher Stütz auf den Fingerspitzen", "Finger gespreizt, Handflächen hoch", "Bei Schmerz zurück auf die Handflächen"]),
        Exercise("wrist_prep", "Handgelenke vorbereiten", .push, .seconds, base: 40, motion: .planche,
                 areas: [.forearms, .mobility],
                 cues: ["Vierfüßler, Finger nach hinten drehen", "Sanft vor und zurück schaukeln", "Fundament für Elbow Lever und Handstand"]),
    ]

    // MARK: Haltung & flacher Bauch (Hohlkreuz ausgleichen)
    static let posture: [Exercise] = [
        Exercise("glute_bridge_hold", "Glute Bridge halten", .legs, .seconds, base: 30, motion: .bridge,
                 areas: [.legs, .mobility],
                 cues: ["Rückenlage, Füße aufgestellt", "Hüfte hoch, Po fest anspannen", "Rippen runter – kein Hohlkreuz"]),
        Exercise("knee_chest", "Knie zur Brust halten", .core, .seconds, base: 30, motion: .kneeChest,
                 areas: [.mobility, .core],
                 cues: ["Rückenlage, beide Knie zur Brust ziehen", "Unteren Rücken in den Boden drücken", "Ruhig atmen"]),
        Exercise("posterior_tilt", "Becken kippen an der Wand", .core, base: 12, motion: .stretch,
                 areas: [.mobility, .core],
                 cues: ["Gerade an eine Wand stellen", "Unteren Rücken flach an die Wand drücken – Bauch einziehen", "Po anspannen, 2 s halten"]),
    ]

    // MARK: Extras
    static let extras: [Exercise] = [
        Exercise("chair_dip", "Stuhl-Dips", .push, base: 12, motion: .benchDip, areas: [.arms, .chest],
                 cues: ["Hände hinter dir auf einen stabilen Stuhl", "Ellbogen nach hinten", "Bis 90° beugen"]),
        Exercise("bar_dip", "Dips", .push, base: 8, motion: .dip, needs: .dips, test: 15, areas: [.chest, .arms, .shoulders],
                 cues: ["Schultern weg von den Ohren", "Leicht nach vorn lehnen", "Bis 90° runter"]),
        Exercise("mountain_climber", "Bergsteiger", .core, .seconds, base: 25, motion: .mountain,
                 cues: ["Hohe Stütz-Position", "Knie abwechselnd zur Brust", "Hüfte tief halten"]),
        Exercise("mc_reps", "Bergsteiger", .core, base: 40, motion: .mountain,
                 cues: ["Hohe Stütz-Position", "Knie abwechselnd zur Brust – jedes Knie zählt", "Tempo hoch, Hüfte tief"]),
        Exercise("jump_rope", "Seilspringen", .legs, .seconds, base: 45, motion: .jumpingJack, needs: .rope,
                 cues: ["Leicht auf den Fußballen", "Handgelenke drehen, nicht die Arme", "Locker und schnell"]),
        Exercise("burpee", "Burpees", .legs, base: 8, motion: .burpee,
                 cues: ["Hände runter, Füße zurück", "Optional Liegestütz", "Hochspringen und klatschen"]),
        Exercise("glute_bridge", "Glute Bridge", .legs, base: 15, motion: .bridge,
                 cues: ["Rückenlage, Füße aufgestellt", "Po hochdrücken", "Oben anspannen"]),
        Exercise("calf_raise", "Wadenheben", .legs, base: 20, motion: .calf,
                 cues: ["Auf eine Stufe stellen", "Ganz hoch auf die Zehen", "Langsam ablassen"]),
        Exercise("crunch", "Crunches", .core, base: 15, motion: .crunch,
                 cues: ["Knie angewinkelt", "Schultern rollen hoch", "Nacken locker"]),
        // Aufwärmen & Dehnen
        Exercise("arm_circles", "Armkreisen", .push, .seconds, base: 20, motion: .armCircle,
                 cues: ["Arme seitlich gestreckt", "Kleine, dann große Kreise", "Richtung wechseln"]),
        Exercise("slow_squat", "Langsame Kniebeugen", .legs, base: 10, motion: .squat,
                 cues: ["Ganz bewusst", "Gelenke aufwärmen", "Tief atmen"]),
        Exercise("stretch_chest", "Brust dehnen", .push, .seconds, base: 30, motion: .stretch,
                 cues: ["Arm an Türrahmen oder Wand", "Oberkörper wegdrehen", "Locker atmen"]),
        Exercise("stretch_hams", "Beinrückseite dehnen", .legs, .seconds, base: 30, motion: .forwardFold,
                 cues: ["Beine gestreckt", "Mit geradem Rücken nach vorn", "Nicht wippen"]),
        Exercise("child_pose", "Kindhaltung", .core, .seconds, base: 40, motion: .childPose,
                 cues: ["Po auf die Fersen", "Arme weit nach vorn", "Rücken entspannen"]),
        Exercise("hip_flexor", "Hüftbeuger dehnen", .legs, .seconds, base: 30, perSide: true, motion: .lunge, areas: [.mobility],
                 cues: ["Tiefer Ausfallschritt, hinteres Knie am Boden", "Po anspannen, Hüfte nach vorn schieben", "20–30 Sekunden halten – öffnet das Hohlkreuz"]),
        Exercise("cobra", "Kobra", .core, .seconds, base: 30, motion: .cobra,
                 cues: ["Bauchlage, Hände unter den Schultern", "Oberkörper sanft heben", "Bauch dehnen"]),
    ]

    static let all: [Exercise] = push + pullFloor + pullBar + core + legs + plyo + skill + arms + posture + extras
    private static let byId: [String: Exercise] = Dictionary(all.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })

    static func exercise(_ id: String) -> Exercise {
        byId[id] ?? push[3]
    }

    /// Progressionsleiter einer Säule für die vorhandene Ausrüstung.
    static func ladder(_ pillar: Pillar, equipment: Set<Equipment>) -> [Exercise] {
        let list: [Exercise]
        switch pillar {
        case .push: list = push
        case .pull: list = Equipment.has(.bar, in: equipment) ? pullBar : pullFloor
        case .core: list = core
        case .legs: list = legs
        case .skill: list = skill
        }
        return list.filter { Equipment.has($0.needs, in: equipment) }
    }
}
