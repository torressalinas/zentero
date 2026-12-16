// SPDX-License-Identifier: AGPL-3.0-or-later · Copyright (C) 2026 torressalinas
/* Zentero! — frases para la concentración y la serenidad, en español e inglés.

   Criterios
   · Solo obras en dominio público en España y en la Unión Europea: textos antiguos o autores
     fallecidos hace más de 80 años (el plazo más largo de la ley española, para autores muertos
     antes de 1987). Una o dos frases por obra, siempre con autor y obra.
   · Todas las traducciones son propias, hechas a partir del original (pali, chino clásico, latín,
     griego, francés, alemán, ruso, inglés o español). No se reproduce ninguna traducción ajena.
     Cuando el original está en español o en inglés, esa versión es el texto original.
   · Se excluyen atribuciones apócrifas muy difundidas; las referencias permiten localizar cada
     pasaje (capítulo, verso o carta).
   · Simone Weil (†1943) está en dominio público en España y en la UE; en EE. UU. sus obras
     póstumas pueden seguir protegidas, y de cada una se cita una sola frase con su referencia.

   Formato: [texto_es, texto_en, autor_es, autor_en, fuente_es, fuente_en] */
"use strict";

var ZenteroQuotes = [
  // ---- Dhammapada (pali) ----
  ["La mente va delante de todas las cosas; la mente las gobierna; de mente están hechas.",
    "Mind goes before all things; mind is their master; of mind they are made.",
    "Buda", "The Buddha", "Dhammapada, 1", "Dhammapada, 1"],
  ["En este mundo, la enemistad nunca se calma con enemistad; se calma con la no-enemistad. Es una ley de siempre.",
    "In this world enmity is never calmed by enmity; it is calmed by non-enmity. This is a timeless law.",
    "Buda", "The Buddha", "Dhammapada, 5", "Dhammapada, 5"],
  ["Mejor que mil palabras sin sentido es una sola palabra con sentido que, al oírla, serena.",
    "Better than a thousand words strung together without meaning is one meaningful word that brings calm to whoever hears it.",
    "Buda", "The Buddha", "Dhammapada, 100", "Dhammapada, 100"],
  ["Como una roca maciza no se mueve con el viento, así los sabios no vacilan ante la censura ni ante el elogio.",
    "As a single mass of rock does not stir in the wind, so the wise do not waver amid blame and praise.",
    "Buda", "The Buddha", "Dhammapada, 81", "Dhammapada, 81"],
  ["Gota a gota se llena hasta el cántaro; así el sabio, reuniendo poco a poco, se llena de bien.",
    "Falling drop by drop, even a water jar fills; so the wise, gathering little by little, fill themselves with good.",
    "Buda", "The Buddha", "Dhammapada, 122", "Dhammapada, 122"],
  ["De la práctica constante nace la sabiduría; sin ella, la sabiduría se pierde.",
    "From steady practice wisdom is born; without it, wisdom dwindles.",
    "Buda", "The Buddha", "Dhammapada, 282", "Dhammapada, 282"],

  // ---- Aṅguttara Nikāya (pali) ----
  ["Monjes, no veo ninguna otra cosa que, una vez cultivada, se vuelva tan dócil como la mente.",
    "Monks, I see no other single thing that, once cultivated, becomes as pliable as the mind.",
    "Aṅguttara Nikāya", "Aṅguttara Nikāya", "Libro de los Unos", "Book of the Ones"],
  ["Luminosa es esta mente, monjes; pero la manchan impurezas que llegan como visitantes.",
    "Luminous is this mind, monks; but it is stained by impurities that arrive like visitors.",
    "Aṅguttara Nikāya", "Aṅguttara Nikāya", "Libro de los Unos", "Book of the Ones"],

  // ---- China clásica ----
  ["Un viaje de mil li empieza bajo los pies.",
    "A journey of a thousand li begins beneath one's feet.",
    "Laozi", "Laozi", "Tao Te Ching, 64", "Tao Te Ching, 64"],
  ["Quien conoce a los demás es sagaz; quien se conoce a sí mismo es lúcido.",
    "Whoever knows others is clever; whoever knows themselves is clear-sighted.",
    "Laozi", "Laozi", "Tao Te Ching, 33", "Tao Te Ching, 33"],
  ["Treinta radios comparten un cubo; la utilidad del carro está en el vacío del centro.",
    "Thirty spokes share a single hub; the cart is useful because of the empty space at its centre.",
    "Laozi", "Laozi", "Tao Te Ching, 11", "Tao Te Ching, 11"],
  ["Saber que se sabe lo que se sabe, y que no se sabe lo que no se sabe: eso es saber.",
    "To know that you know what you know, and that you do not know what you do not know: that is knowing.",
    "Confucio", "Confucius", "Analectas, II, 17", "Analects, 2.17"],

  // ---- Antigüedad grecolatina ----
  ["No es que tengamos poco tiempo, sino que hemos perdido mucho.",
    "It is not that we have little time, but that we have lost a great deal of it.",
    "Séneca", "Seneca", "Sobre la brevedad de la vida, 1, 3", "On the Shortness of Life, 1.3"],
  ["Mientras se aplaza, la vida pasa de largo.",
    "While it is put off, life runs past.",
    "Séneca", "Seneca", "Cartas a Lucilio, 1, 2", "Letters to Lucilius, 1.2"],
  ["Todo, Lucilio, nos es ajeno; solo el tiempo es nuestro.",
    "Everything, Lucilius, belongs to others; time alone is ours.",
    "Séneca", "Seneca", "Cartas a Lucilio, 1, 3", "Letters to Lucilius, 1.3"],
  ["No son las cosas las que perturban a las personas, sino los juicios que se forman sobre las cosas.",
    "It is not things that trouble people, but their judgements about things.",
    "Epicteto", "Epictetus", "Enquiridión, 5", "Enchiridion, 5"],
  ["Recuerda que vivir feliz depende de muy pocas cosas.",
    "Remember that living happily depends on very few things.",
    "Marco Aurelio", "Marcus Aurelius", "Meditaciones, VII, 67", "Meditations, 7.67"],

  // ---- Edad Moderna ----
  ["La cosa más grande del mundo es saber ser de uno mismo.",
    "The greatest thing in the world is knowing how to be one's own.",
    "Michel de Montaigne", "Michel de Montaigne", "Ensayos, I, 39, «De la soledad» (1580)", "Essays, I.39, “Of Solitude” (1580)"],
  ["La lectura hace al hombre completo; la conversación, al hombre ágil; y la escritura, al hombre preciso.",
    "Reading maketh a full man; conference a ready man; and writing an exact man.",
    "Francis Bacon", "Francis Bacon", "Ensayos, «De los estudios» (1625)", "Essays, “Of Studies” (1625)"],
  ["Lo bueno, si breve, dos veces bueno.",
    "The good, if brief, is twice as good.",
    "Baltasar Gracián", "Baltasar Gracián", "Oráculo manual y arte de prudencia, 105 (1647)", "Oráculo manual y arte de prudencia, 105 (1647)"],
  ["Toda la desgracia de los hombres viene de una sola cosa: no saber quedarse en reposo en una habitación.",
    "All the unhappiness of human beings comes from a single thing: not knowing how to stay at rest in a room.",
    "Blaise Pascal", "Blaise Pascal", "Pensamientos, «Diversión» (1670)", "Pensées, “Diversion” (1670)"],
  ["Pero todo lo excelso es tan difícil como raro.",
    "But all things excellent are as difficult as they are rare.",
    "Baruch Spinoza", "Baruch Spinoza", "Ética, V, prop. 42, escolio (1677)", "Ethics, V, prop. 42, scholium (1677)"],
  ["Si he visto más lejos, es porque estoy sobre hombros de gigantes.",
    "If I have seen further it is by standing on the shoulders of Giants.",
    "Isaac Newton", "Isaac Newton", "Carta a Robert Hooke (5 de febrero de 1675/76)", "Letter to Robert Hooke (5 February 1675/76)"],

  // ---- Siglos XIX y XX ----
  ["Nuestra vida se desmenuza en detalles. […] Simplifica, simplifica.",
    "Our life is frittered away by detail. … Simplify, simplify.",
    "Henry David Thoreau", "Henry David Thoreau", "Walden, cap. II (1854)", "Walden, ch. 2 (1854)"],
  ["No hay guerreros más fuertes que esos dos: la paciencia y el tiempo.",
    "There are no warriors stronger than those two: patience and time.",
    "León Tolstói", "Leo Tolstoy", "Guerra y paz (1869)", "War and Peace (1869)"],
  ["No hay grandeza donde no hay sencillez, bondad y verdad.",
    "There is no greatness where there is no simplicity, goodness and truth.",
    "León Tolstói", "Leo Tolstoy", "Guerra y paz (1869)", "War and Peace (1869)"],
  ["Mi experiencia es aquello a lo que acepto atender.",
    "My experience is what I agree to attend to.",
    "William James", "William James", "Principios de psicología, cap. XI (1890)", "The Principles of Psychology, ch. 11 (1890)"],
  ["Todo hombre puede ser, si se lo propone, escultor de su propio cerebro.",
    "Anyone can, if they set out to, be the sculptor of their own brain.",
    "Santiago Ramón y Cajal", "Santiago Ramón y Cajal", "Reglas y consejos sobre investigación científica (1897)", "Reglas y consejos sobre investigación científica (1897)"],
  ["Ten paciencia con todo lo que aún no está resuelto en tu corazón e intenta amar las preguntas mismas, como habitaciones cerradas.",
    "Have patience with everything still unresolved in your heart, and try to love the questions themselves, like locked rooms.",
    "Rainer Maria Rilke", "Rainer Maria Rilke", "Cartas a un joven poeta, 16 de julio de 1903", "Letters to a Young Poet, 16 July 1903"],
  ["Caminante, no hay camino, se hace camino al andar.",
    "Traveller, there is no road; the road is made by walking.",
    "Antonio Machado", "Antonio Machado", "Campos de Castilla, «Proverbios y cantares», XXIX (1917)", "Campos de Castilla, “Proverbios y cantares”, XXIX (1917)"],
  ["La atención es la forma más rara y más pura de la generosidad.",
    "Attention is the rarest and purest form of generosity.",
    "Simone Weil", "Simone Weil", "Carta a Joë Bousquet (1942)", "Letter to Joë Bousquet (1942)"],
  ["La atención, en su grado más alto, es lo mismo que la oración.",
    "Attention, at its highest degree, is the same thing as prayer.",
    "Simone Weil", "Simone Weil", "La gravedad y la gracia (1947)", "Gravity and Grace (1947)"],
  ["El arraigo es quizá la necesidad más importante y más ignorada del alma humana.",
    "Rootedness may be the most important and the most overlooked need of the human soul.",
    "Simone Weil", "Simone Weil", "Echar raíces (1949)", "The Need for Roots (1949)"],
];
