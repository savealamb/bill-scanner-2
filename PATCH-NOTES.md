# Bill Scanner 2: close the box

The first version could tell you what was in front of the camera. Then the number was gone. This one gets you from a pile of cash to a signed count sheet.

## Added
- **A running count.** Photograph the box a handful at a time and the total adds up. It is still there if the page closes.
- **"Already counted?"** Bill Scanner reads the serial numbers it can see. When the digits match an earlier reading, it shows both pictures and asks. You can change your last answer until you add the bills. If it cannot read a serial and you have already counted a bill of that value, it asks whether this one is new.
- **Tap to fix.** Every outline is a button. Change a value, remove something that is not a bill, or tap an empty spot to add one that was missed.
- **Close the box.** Type the coins, starting cash and sales. See at once if you are over or short.
- **Next time's float, picked for you.** Say how much to leave in the box and it lists which bills and coins to keep and which to bank.
- **A count sheet to sign.** One printed page with every total, a small photo of each handful and lines for two people. There is a CSV too.
- **Take photo** in the camera view, plus drop and paste for pictures.
- **Two real sample photos,** so you can try the whole thing without any cash.

## Changed
- Between photos the frame shows the last handful you counted, not the example bills.
- Outlines now follow the whole bill, even where a hand or another bill covers part of it. Before, they traced only the reference picture that matched and could sit crooked.
- Photos are now read at up to 4096 pixels on the long edge instead of 800 pixels wide, which is what makes the serial numbers legible. It takes longer: about 6 to 8 seconds a photo on the two-core computer we tested on.
- Photo outlines no longer show a match percentage. Check each one, and tap it if it is wrong.
- Some bills must be confirmed before the handful can be added: a value guessed from a small piece of a bill, the weaker of two values found on one bill, and everything in a very dark photo.
- **Thorough scan** is now called **Look harder for small bills**.
- The moving sample is now **Live demo**.

## Fixed
- A very dark photo could show bills that were not there. The page now asks about every bill in one.
- The scanner now knows a bill's face from its back. If a serial cannot be checked because the bill is face down, it says so.
- One bill is no longer outlined twice in the cases we found.

## Still true
It reads US bills from $1 to $100, cannot spot a fake, and can be wrong. You have the last word on every bill.
