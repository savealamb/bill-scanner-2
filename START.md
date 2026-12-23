# Bill Scanner

Count a fundraiser's cash box with a phone or a laptop. Open `index.html` in a recent browser. Nothing you photograph or type leaves the device.

## 1. Count
1. Spread a handful of bills face up, serial numbers showing. Choose **Open camera** and **Take photo**, or **Open photo**. No bills handy? Choose **Try a sample photo**, then do it again: the second sample contains three bills from the first.
2. Check the outlines. Tap one to change its value or say it is not a bill. Tap an empty spot to add a bill the scanner missed.
3. The scanner reads the serial number on each face-up bill. If it matches a bill you already counted, both numbers appear side by side and you decide. If a serial cannot be read and you have already counted bills of that value, the page asks whether the bill is new. It never adds such a bill without asking.
4. Choose **Add**. Repeat until the box is empty. **Remove** takes a handful out again, and **Undo remove** puts it back.

## 2. Close the box
Type the coins, the cash the box started with and the recorded sales. The page shows whether you are over or short. Enter how much to leave for next time and it lists which bills and coins to leave and which to take to the bank. **Print count sheet** makes one page with room for two people to sign. **Save CSV** makes a file for a spreadsheet.

The count stays in this browser until you choose **Start a new box**.

## Good photos
- Up to about eight bills at a time, flat and not covering each other's serials.
- Near enough that you can read the serials in the photo yourself.
- A bill lying face down is still counted, but its serial cannot be checked.

## Limits
- US bills from $1 to $100. No other currency. Coins are typed.
- It cannot tell a real bill from a fake one.
- It can miss or misread a bill, so look at every outline before you add. See [RESULTS.md](RESULTS.md) for how often.
- The repeat check compares the eight digits, not the letters, so the page always asks and never removes a bill by itself.
- A browser may block the camera on a page opened from a file. Open it over HTTPS or localhost, or use **Open photo**.

**Live demo** plays the original moving sample. **Style**, the wallpaper buttons and **Read total** work as before.
