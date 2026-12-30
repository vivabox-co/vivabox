# WhatsApp à l'acheteur

Textes proposés, à valider un par un par Gautier avant toute activation. Le site ne les envoie pas : il recueille le numéro (`ventas.buyer_phone`), Raoul est le seul expéditeur.

## Règles

- Écrire seulement à `buyer_phone`. Jamais au destinataire d'un cadeau : `recipient_contact` n'est le numéro de l'acheteur que si l'acheteur se fait livrer lui-même.
- Le site prévient l'acheteur à côté du champ depuis la mise en ligne de cette version. Ne pas écrire automatiquement aux commandes plus anciennes.
- Numéro absent ou illisible : pas de WhatsApp, l'e-mail part quand même. Un numéro ne bloque jamais un achat.
- Relire la commande juste avant l'envoi. Une étape ne part qu'une fois par commande.
- Premier message à une personne : signé « hablas con Franko de Vivabox » (choix de Gautier, 30 déc. 2026).
- Textes sans ¿ ni ¡, sans emoji ni astérisque. Dire « Vivabox », jamais « caja ».

## Variables

| Variable | Valeur | Si elle manque |
|---|---|---|
| `{nombre}` | Prénom, ou « equipo de » et l'entreprise | « Hola » seul |
| `{cosa}` | « el regalo para {para} », « tu Vivabox » ou « tus {n} Vivabox » | « tu Vivabox » |
| `{dia}` | Jour de livraison, ex. « viernes 15 de enero » | La phrase disparaît, aucune date inventée |
| `{total}` | Montant payé, ex. « $199.000 » | Le message ne part pas |
| `{link}` | Lien propre à l'étape | Le message ne part pas |

Accorder les verbes au nombre de Vivabox (llega ou llegan, salió ou salieron).

## Messages automatiques

| Étape | Quand | Texte |
|---|---|---|
| Virement signalé | Clic sur « Ya hice el pago » | Hola {nombre}, hablas con Franko de Vivabox. Recibimos tu aviso de pago por {total}. Lo estamos revisando en el banco y te confirmo por aquí apenas lo veamos. |
| Paiement confirmé, physique, jour prévu | Paiement validé | Hola {nombre}, hablas con Franko de Vivabox. Tu pago quedó confirmado. Gracias por regalar Vivabox. Ya estamos preparando {cosa}. Llega el {dia} y te escribo esa mañana. |
| Paiement confirmé, physique, sans jour | Paiement validé | Même début, puis : Te aviso por aquí cuando salga. |
| Paiement confirmé, digital | Paiement validé | Hola {nombre}, hablas con Franko de Vivabox. Tu pago quedó confirmado. Gracias por tu compra. El link de tu regalo ya está en tu correo. Ahí escribes tu mensaje y lo envías cuando quieras. Si no ves el correo, respóndeme aquí. |
| Carte pas écrite | Avant la préparation, si la carte est vide | Hola {nombre}. {cosa} está casi listo y falta el mensaje de la tarjeta. Quieres escribir unas palabras para {para}? Lo haces aquí: {link}. Si prefieres dejarla en blanco, me dices. |
| Matin de la livraison | Vers 9 h, si un jour est prévu et que la livraison est l'après-midi | Hola {nombre}. Hoy en la tarde entregamos {cosa}. Te aviso por aquí cuando llegue. |
| Box envoyée | « Envoyée », seulement si aucun jour n'était prévu | Hola {nombre}. {cosa} ya salió. Si algo cambia con la dirección, escríbeme por aquí. |
| Box reçue | « Reçu » | Hola {nombre}. {cosa} ya fue entregado. Cómo te fue comprando con nosotros? Tu opinión en Google nos ayuda mucho: {link}. Si algo no salió bien, cuéntame por aquí. |
| Cadeau digital pas envoyé | Un seul rappel, quelques jours après | Hola {nombre}. Tu Vivabox digital sigue esperando tu mensaje. Cuando quieras lo escribes y la envías desde aquí: {link}. Si necesitas ayuda, respóndeme. |
| Pas encore activée, cadeau | Un rappel avant la fin des 6 mois | Hola {nombre}. El regalo para {para} todavía no se ha activado. Se puede activar hasta el {vence}. Si quieres, recuérdale que ya puede elegir su experiencia. |
| Pas encore activée, pour soi | Un rappel avant la fin des 6 mois | Hola {nombre}. Tu Vivabox todavía no se ha activado. Tienes hasta el {vence}. Te ayudo a elegir una experiencia? |

« Gracias por regalar Vivabox » s'emploie quand la personne qui reçoit est connue, sinon « Gracias por tu compra ».

## Messages en un clic

Une personne relit et envoie.

| Étape | Texte |
|---|---|
| Paiement refusé | Hola {nombre}, hablas con Franko de Vivabox. Tu pago de {total} no pasó y la compra quedó pendiente. Puedes intentar con otra tarjeta o por Bre-B. Si quieres, te ayudo por aquí. |
| Virement introuvable | Hola {nombre}. Todavía no vemos tu pago de {total} en el banco. A veces tarda un poco o el valor no coincide. Me envías el comprobante por aquí? Tu pedido sigue reservado. |
| Box non reçue | Hola {nombre}. Todavía no pudimos entregar {cosa}. Lamentamos la demora. Me confirmas la dirección y un horario en que alguien pueda recibir? Con eso coordinamos la nueva entrega. |
| Commande annulée | Hola {nombre}. Tu pedido de {n} Vivabox quedó cancelado. El reembolso de {total} está en proceso y te aviso por aquí cuando salga. Si tienes una duda, escríbeme. |

## Encore à confirmer par Gautier

- Virement signalé : WhatsApp automatique ou e-mail seulement.
- Lien de suivi dans le premier WhatsApp.
