# WhatsApp à l'acheteur

Textes validés un par un par Gautier le 30 décembre 2026. L'activation demande encore son accord. Le site ne les envoie pas : il recueille le numéro (`ventas.buyer_phone`), Raoul est le seul expéditeur.

## Règles

- Écrire seulement à `buyer_phone`. Jamais au destinataire d'un cadeau : `recipient_contact` n'est le numéro de l'acheteur que si l'acheteur se fait livrer lui-même.
- Le site prévient l'acheteur à côté du champ depuis la mise en ligne de cette version. Ne pas écrire automatiquement aux commandes plus anciennes.
- Demande d'arrêt : quand l'acheteur répond qu'il ne veut plus de WhatsApp, plus aucun message automatique ne part vers lui. La politique de données le promet.
- Horaires prudents : lundi à vendredi de 7 h à 19 h, samedi de 8 h à 15 h, jamais le dimanche ni un jour férié. La loi 2300 de 2023 les impose à la publicité et au recouvrement. « Box reçue » demande un avis Google et « paiement refusé » relance un paiement : la limite n'est pas nette, donc on les respecte.
- Numéro absent ou illisible : pas de WhatsApp, l'e-mail part quand même. Un numéro ne bloque jamais un achat.
- Relire la commande juste avant l'envoi. Une étape ne part qu'une fois par commande.
- Signature « hablas con Franko de Vivabox » : paiement confirmé d'une Vivabox physique et paiement refusé. Pour le digital : « te escribimos de Vivabox ».
- Lien de suivi dans les messages d'une Vivabox physique : paiement confirmé, matin de la livraison, box envoyée (choix de Gautier, 30 déc. 2026). Pas dans « digital », « carte pas écrite » ni « reçue ».
- Textes sans ¿ ni ¡, sans emoji ni astérisque. Dire « Vivabox », jamais « caja ».

## Variables

| Variable | Valeur | Si elle manque |
|---|---|---|
| `{nombre}` | Prénom, ou « equipo de » et l'entreprise | « Hola » seul |
| `{cosa}` | « el regalo para {para} », « tu Vivabox » ou « tus {n} Vivabox » | « tu Vivabox » |
| `{dia}` | Jour de livraison, ex. « viernes 15 de enero » | La phrase disparaît, aucune date inventée |
| `{total}` | Montant payé, ex. « $199.000 » | Le message ne part pas |
| `{link}` | Lien propre à l'étape | Le message ne part pas |
| `{seguimiento}` | https://www.vivabox.com.co/pedido/ puis `ventas.id` complet | Les deux dernières lignes disparaissent |

Accorder avec `{cosa}` : el regalo (listo, entregado, va), tu Vivabox (lista, entregada, va), tus {n} Vivabox (listas, entregadas, van, llegan). `<br>` est un retour à la ligne.

## Messages automatiques

| Étape | Quand | Texte |
|---|---|---|
| Paiement confirmé, physique, jour prévu | Paiement validé | Hola {nombre}, hablas con Franko de Vivabox. Tu pago quedó confirmado. Gracias por regalar Vivabox. Ya estamos preparando {cosa}. Llega el {dia} y te escribo esa mañana.<br><br>Puedes seguir tu pedido aquí:<br>{seguimiento} |
| Paiement confirmé, physique, sans jour | Paiement validé | Même début, puis : Te aviso por aquí cuando salga.<br><br>Puedes seguir tu pedido aquí:<br>{seguimiento} |
| Paiement confirmé, digital, message pas encore écrit | Paiement validé et `message_mensaje` est NULL | Hola {nombre}, te escribimos de Vivabox. Tu pago quedó confirmado. Gracias por tu compra. El link de tu regalo ya está en tu correo. Ahí escribes tu mensaje y lo envías cuando quieras. Si no ves el correo, respóndeme aquí. |
| Paiement confirmé, digital, message déjà écrit | Paiement validé et `message_mensaje` n'est pas NULL (vide compris) | Hola {nombre}, te escribimos de Vivabox. Tu pago quedó confirmado. Gracias por tu compra. Tu regalo está listo. El link ya está en tu correo y lo envías cuando quieras. Si no ves el correo, respóndeme aquí. |
| Carte pas écrite | Avant la préparation, si la carte est vide | Hola {nombre}. {cosa} está casi listo y falta el mensaje de la tarjeta. Quieres escribir unas palabras para {para}? Lo haces aquí: {link}. Si prefieres dejarla en blanco, me dices. |
| Matin de la livraison | Vers 9 h, si un jour est prévu et que la livraison est l'après-midi | Hola {nombre}. Hoy en la tarde entregamos {cosa}. Te aviso por aquí cuando llegue.<br><br>Puedes seguir tu pedido aquí:<br>{seguimiento} |
| Box envoyée | « Envoyée », seulement si aucun jour n'était prévu | Hola {nombre}. {cosa} ya va en camino. Te aviso por aquí cuando llegue.<br><br>Puedes seguir tu pedido aquí:<br>{seguimiento} |
| Box reçue | « Reçu » | Hola {nombre}. {cosa} ya fue entregado. Cómo te fue comprando con nosotros? Tu opinión en Google nos ayuda mucho: {link}. Si algo no salió bien, cuéntame por aquí. |

« Gracias por regalar Vivabox » s'emploie quand la personne qui reçoit est connue, sinon « Gracias por tu compra ».

## Messages en un clic

Une personne relit et envoie.

| Étape | Texte |
|---|---|
| Paiement refusé | Hola {nombre}, hablas con Franko de Vivabox. Tu pago de {total} no pasó y la compra quedó pendiente. Puedes intentar con otra tarjeta o por Bre-B. Si quieres, te ayudo por aquí. |

## Pas de WhatsApp

Gautier les a jugés inutiles, ne pas les ajouter : virement signalé, virement introuvable, livraison non faite, commande annulée, rappel d'un cadeau digital pas envoyé, rappel d'une Vivabox pas activée. Les e-mails déjà en place continuent.
