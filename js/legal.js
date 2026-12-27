/* Fylunor — Terms of Service, Privacy Policy, and the short backup note.
 *
 * Every sentence here is a claim about what the app really does. When a feature
 * changes, the sentence about it changes in the same commit.
 *
 * This file is the original. privacy.html, terms.html and docs/TERMS.md are
 * made from it: run `node tool/make-legal.mjs` after any change here.
 *
 * REFUNDS ARE NOT OFFERED, by decision. That is said here, under paying for Pro.
 * There is no refunds page and none should be added.
 */
const LEGAL_CONTACT = 'support@lyvorianstudio.co.in';
const LEGAL_DATE = '27 December 2026';
const LEGAL_DELETE = 'https://fylunor.lyvorianstudio.co.in/delete-account.html';

const LEGAL = {
  terms: {
    title: 'Terms of Service',
    lead: `From ${LEGAL_DATE}. These are the rules for using Fylunor, an app made by Lyvorian Studio in India. By using Fylunor, you agree to them. If you do not agree, please do not use the app.`,
    parts: [
      ['Who can use Fylunor', [
        'Anyone who can agree to these terms by law. If you are under 18, a parent or guardian must agree for you.',
        'If you use Fylunor for a company, you confirm that you may agree for that company.'
      ]],
      ['Your files are yours', [
        'You own everything you make, scan or bring into Fylunor. We do not claim any right over it, and we do not read it, sell it or use it for advertising.',
        'You must have the right to use the files and pictures you bring in.'
      ]],
      ['Looking after your files', [
        'Your files are kept on your device. We have no copy, so we cannot bring back a file that is lost.',
        'Removing the app, clearing its storage, or losing or resetting your device can remove the files inside it. Please keep a backup of anything important, and check that it opens.',
        'Files in the trash are erased after 30 days.',
        'Files you save to your phone go to the Fylunor folder in Documents. They stay there if you remove the app, and other apps you allow to see your files may open them.',
        'If you forget your Vault passphrase, nobody can open those files again. We cannot either.'
      ]],
      ['Google Drive backup', [
        'Backup is off until you turn it on. It copies your files to your own Google Drive, and uses your Drive space.',
        'Google’s own terms apply to Google Drive. If you delete the backup from Drive, or lose your Google account, we cannot restore it.'
      ]],
      ['Your account', [
        'You can use Fylunor as a guest, with Google, or with an email and password.',
        'Keep your password safe, and tell us if you think someone else has used your account.',
        `To delete your account, open Profile and choose Delete account. Without the app, use ${LEGAL_DELETE}. It takes effect at once and cannot be undone. It stops a subscription from our website. One from Google Play must be cancelled in Google Play first.`
      ]],
      ['Free and Pro', [
        'The app can be downloaded without paying. Some features work without paying, some have limits, and some need Fylunor Pro. The app shows which is which.',
        'We may change what is in Free or Pro. If you have already paid, a feature you paid for stays until the end of that period.'
      ]],
      ['Paying for Pro', [
        'Pro is a subscription, by the month or by the year. The price is shown before you pay.',
        'In the Android app, Google Play takes the payment, under Google Play’s own terms. It is charged again every month or every year, until you cancel in Google Play. If there is a trial, the first payment is taken when the trial ends.',
        'On our website, a payment company such as Razorpay takes the payment, under its own terms. The monthly plan is charged again each month to the same payment method, until you cancel, for up to 12 payments. The yearly plan is one payment for one year, and it does not renew by itself. If there is a trial, the date of the first charge is shown before you start.',
        'We never see your full card number.',
        'To cancel a subscription from the Android app, open Google Play, then Payments and subscriptions, and cancel it there. Removing the app does not cancel it.',
        `To cancel one from our website, open Profile, then Fylunor Pro, and choose Cancel Pro, before the next payment date. You can also stop the automatic payment in your UPI app or with your bank, or write to ${LEGAL_CONTACT} from the email on your account.`,
        'Refunds are not offered. Cancelling stops future charges. It does not return money for the current period, and Pro stays on until that period ends. Deleting your account ends Pro at once. For a payment taken by Google Play, Google’s own rules apply as well.',
        'If you were charged by mistake, for example twice, or after you cancelled, write to us and we will look into it and correct it.',
        'If the price changes, we will tell you before it applies to you, so that you can cancel first.'
      ]],
      ['When Pro ends', [
        'You keep every file you made, and you can still open, share and save them. Only the Pro features and higher limits stop. If a file has more old versions than Free keeps, the oldest ones go as you save it again, except any you pinned.'
      ]],
      ['Ads', [
        'Without Pro, the Android app shows ads from Google AdMob. We do not choose each ad, and we are not responsible for what is advertised.'
      ]],
      ['Please check your work', [
        'Reading text from pictures, changing a file from one kind to another, and calculations can contain mistakes. Check the result before you rely on it, above all for money, dates, names and numbers.',
        'Templates, agreements and forms are starting points. They are not legal, tax, medical or financial advice. Laws differ from place to place, so ask a qualified person when it matters.',
        'A signature added in Fylunor is a picture of your signature with a record of when it was added. Whether it is accepted depends on the law and on the person or office receiving it. Some papers need a stamp, a witness, registration or a certified digital signature.',
        'Fylunor is not part of any government or connected to one. The office or website you send a file to decides whether to accept it.'
      ]],
      ['What is not allowed', [
        'Making false documents, copying someone’s signature or identity, or cheating anyone.',
        'Opening, changing or unlocking files that you have no right to.',
        'Breaking the law, or making or sharing anything that harms others or takes what is theirs.',
        'Attacking or overloading our server, getting round the limits or payment, or copying and selling the app.',
        'If you do these things, we may close your account. The files on your device stay yours.'
      ]],
      ['Our app', [
        'The app, its name, its design and its pictures belong to Lyvorian Studio or to the people who let us use them. You may use the app, but not copy or sell it.',
        'You may use the documents you make from our templates for any lawful purpose, including business.',
        'Fylunor includes open source software and fonts, which have their own licences.'
      ]],
      ['Changes to the app', [
        'We may add, change or remove features, and the app may sometimes not work. If we ever stop Fylunor, we will try to tell you early enough to save your files.'
      ]],
      ['Our responsibility', [
        'We work to keep Fylunor reliable, but it is provided as it is, without a promise that it will always work or have no mistakes.',
        'As far as the law allows, we are not responsible for lost files, lost profit or other indirect loss from using the app. The most we would have to pay is what you paid us for Fylunor in the 12 months before the problem.',
        'Nothing here removes a right that the law gives you and does not let us take away, including your rights as a consumer.'
      ]],
      ['Changes to these terms', [
        'We may update these terms. If a change matters, we will tell you in the app before it applies. If you keep using Fylunor after that, you accept it.'
      ]],
      ['Law', [
        'Indian law applies to these terms. Please write to us first, so that we can try to settle any problem. If we cannot, the courts in India will decide.'
      ]],
      ['Contact', [`Lyvorian Studio, ${LEGAL_CONTACT}`]]
    ]
  },

  /* Documents: never sent to us, full stop. Everything else is named exactly.
     What the server keeps is in fylunor-server: accounts.py (users, otps,
     sessions) and store.py (entitlements, web_checkouts). See docs/BILLING.md. */
  privacy: {
    title: 'Privacy Policy',
    lead: `From ${LEGAL_DATE}. What stays on your device, what leaves it, and why.`,
    parts: [
      ['Your documents', [
        'They stay on your device unless you turn on backup or share them yourself. Backup writes only to your own Google Drive, never to a Fylunor server.',
        'On a phone, Fylunor keeps a second copy of them in its own private folder, so the phone cannot lose them when it runs short of space. Other apps cannot open that folder. A file you erase for good is erased from it too, and removing the app removes it.',
        'Fylunor asks Android to leave your files out of the phone’s own cloud backup. Moving your apps straight to a new phone can still bring them across.',
        'The camera is used only while the scanner or a code reader is open, and only if you allow it. The picture is looked at on your device to find the page or the code. Only the pages that are taken are kept, with your other files. The pictures from reading a code, a ticket or an answer sheet are not kept. What the code says is shown to you, and is kept only if you save it. While the camera is on, the motion sensor of your device tells the scanner when it is held still. What it says is used at once, on your device, and is not kept or sent.',
        'Some tools remember a little so you can carry on later: the right answers of a test, and which ticket codes came in and when. This stays on your device with your other work. A certificate file and its password are used on your device to sign, and are not kept.',
        'Scanning, reading text and every PDF tool run on your device, so Fylunor holds no copy of your files.'
      ]],
      ['If you sign in with Google', [
        'Google gives the app your name, your email address and your picture. They are shown to you in the app and kept on your device.',
        'Fylunor asks its server whether you have Pro. That check sends your Google sign-in token, and the server uses it only to ask Google which account it belongs to. Nothing about you is recorded unless you start to subscribe.'
      ]],
      ['If you make an account with email', [
        'Our server keeps your name, your email address, and your password in a scrambled form that cannot be turned back into the password. It also keeps a record of where you are signed in, so that signing out works.',
        'We email you a code to confirm your address, to change your password or to delete your account. An email company, Brevo, delivers it for us, so it handles your address.'
      ]],
      ['If you subscribe', [
        'Our server keeps your account identifier, your email address, and your subscription: which plan, its status, its dates and its payment reference. Google Play, or on our website the payment company, handles your card or UPI details. We do not keep them.',
        'When you buy in the Android app, we give Google Play a scrambled form of your account number, so that nobody else can use your subscription.'
      ]],
      ['Ads, in the Android app without Pro', [
        'The banner comes from Google AdMob. To show it and count it, Google collects your device’s advertising ID, your IP address and the rough location it suggests, and how you interact with the ad. It is given nothing about your documents.',
        'You can reset or delete the advertising ID in your phone’s settings. With Pro, no ads are requested at all.'
      ]],
      ['Speaking and listening', [
        'Voice typing, where it is offered, uses your browser. Some browsers, such as Chrome, send what you say to their own company to turn it into words. Fylunor does not receive or keep the sound.',
        'Reading aloud uses only voices that work without the internet, so the words being read stay on your device.'
      ]],
      ['The Fylunor folder', [
        'On a phone, Fylunor makes a folder named Fylunor in Documents. Only files you choose to save are put there. Other apps you allow to see your files may open them.'
      ]],
      ['Children', ['Fylunor is made for general use, and is not directed at children.']],
      ['Seeing or deleting what we keep', [
        `To delete it, open Profile and choose Delete account, or use ${LEGAL_DELETE} without the app. Everything our server keeps about you is deleted at once. Google Play or the payment company keeps its own payment records for as long as the law asks.`,
        `To see or correct it, write to ${LEGAL_CONTACT} from the email on your account.`
      ]],
      ['Questions and complaints', [
        `Write to the Grievance Officer, Lyvorian Studio, at ${LEGAL_CONTACT}, with the word Grievance in the subject. We answer within 30 days.`,
        'If that does not settle it, you can go to the Data Protection Board of India.'
      ]]
    ]
  },

  backup: {
    title: 'Backup and privacy',
    lead: 'Fylunor never stores your documents on a Fylunor server. Choose exactly which folders to back up, and leave out anything sensitive.',
    parts: []
  }
};
