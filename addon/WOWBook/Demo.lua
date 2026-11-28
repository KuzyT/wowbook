local _, ns = ...
local bounds = {0, 5, 10, 15, 20, 25, 30}
local ru = GetLocale() == "ruRU"
ns.AddBook({id = "00000000000000000000000000000001", title = ru and "Хранительница фонаря" or "The Lantern Keeper", bounds = bounds, cover = true}, "WOWBook\\Demos\\")
ns.AddBook({id = "00000000000000000000000000000002", title = ru and "Карта дождя" or "The Map of Rain", bounds = bounds, cover = true}, "WOWBook\\Demos\\")
