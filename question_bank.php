<?php
declare(strict_types=1);
// Illustrative AI-authored answer rankings, not measured survey statistics.
function feudQuestionBank(): array {
    $regular=[
        ['Magbanggit ng madalas nakikita sa loob ng jeepney.',['Pasahero'=>34,'Barya'=>22,'Salamin'=>16,'Hawakan'=>12,'Karátula ng ruta'=>10,'Upuan'=>6]],
        ['Magbanggit ng nilalagay sa pandesal.',['Mantikilya'=>33,'Keso'=>25,'Peanut butter'=>19,'Itlog'=>15,'Palaman na tsokolate'=>8]],
        ['Magbanggit ng binibili kapag malakas ang ulan.',['Payong'=>38,'Kapote'=>24,'Bota'=>16,'Mainit na pagkain'=>13,'Tsinelas'=>9]],
        ['Magbanggit ng ginagawa habang naghihintay sa mahabang pila.',['Nagce-cellphone'=>40,'Nakikipagkuwentuhan'=>22,'Nakikinig ng musika'=>15,'Tumingin sa oras'=>13,'Umuupo'=>10]],
        ['Magbanggit ng madalas makalimutang dalhin paglabas ng bahay.',['Cellphone'=>32,'Susi'=>28,'Wallet'=>21,'ID'=>12,'Payong'=>7]],
        ['Magbanggit ng pagkain na karaniwang nasa handaan ng kaarawan.',['Spaghetti'=>36,'Cake'=>28,'Pancit'=>16,'Fried chicken'=>12,'Lumpia'=>8]],
        ['Magbanggit ng ginagawa bago matulog.',['Nagse-cellphone'=>34,'Nagsisipilyo'=>25,'Nagdadasal'=>20,'Nagpapalit ng damit'=>12,'Nag-aalarm'=>9]],
        ['Magbanggit ng dahilan kung bakit nawawalan ng signal ang cellphone.',['Malayo sa tower'=>36,'Nasa loob ng gusali'=>26,'Masamang panahon'=>16,'Network problem'=>13,'Naka-airplane mode'=>9]],
        ['Magbanggit ng bagay na sinusuri bago bumiyahe gamit ang motorsiklo.',['Gulong'=>32,'Gasolina'=>26,'Preno'=>20,'Ilaw'=>13,'Langis'=>9]],
        ['Magbanggit ng madalas binibili sa sari-sari store.',['Soft drinks'=>30,'Meryenda'=>26,'Bigas'=>20,'Instant noodles'=>15,'Sabon'=>9]],
        ['Magbanggit ng ginagawa ng pamilya tuwing day off.',['Namamasyal'=>32,'Nagkukuwentuhan'=>24,'Sabay kumakain'=>20,'Nanonood ng pelikula'=>15,'Naglilinis ng bahay'=>9]],
        ['Magbanggit ng bagay na dinadala sa beach.',['Swimwear'=>31,'Pagkain'=>25,'Tuwalya'=>20,'Sunscreen'=>15,'Tubig'=>9]],
        ['Magbanggit ng dahilan kung bakit masaya ang empleyado sa araw ng sahod.',['May pambayad sa bills'=>35,'May pambili ng pagkain'=>25,'May ipon'=>18,'Makakapag-shopping'=>13,'Makakapagbigay sa pamilya'=>9]],
        ['Magbanggit ng ginagawa kapag brownout.',['Nagsisindi ng kandila'=>33,'Gumagamit ng flashlight'=>25,'Lumalabas para magpahangin'=>19,'Nagpapaypay'=>15,'Natutulog'=>8]],
        ['Magbanggit ng nilalagay sa bag bago pumasok sa opisina.',['Wallet'=>29,'Cellphone'=>24,'ID'=>21,'Tubig'=>16,'Baon'=>10]],
        ['Magbanggit ng ginagawa sa videoke party.',['Kumakanta'=>42,'Kumakain'=>22,'Sumasayaw'=>16,'Pumapalakpak'=>12,'Nakikinig'=>8]],
        ['Magbanggit ng dahilan kung bakit nagpapa-deliver ng pagkain.',['Tinatamad magluto'=>35,'Busy sa trabaho'=>25,'Craving'=>19,'Masama ang panahon'=>13,'Walang malapit na tindahan'=>8]],
        ['Magbanggit ng karaniwang ginagawa sa mall.',['Shopping'=>34,'Kumakain'=>27,'Nanonood ng sine'=>18,'Namamasyal'=>13,'Naggo-grocery'=>8]],
        ['Magbanggit ng bagay na makikita sa mesa ng kusina.',['Plato'=>32,'Kutsara at tinidor'=>24,'Baso'=>19,'Pagkain'=>16,'Tissue'=>9]],
        ['Magbanggit ng kadalasang niluluto kapag may bisita.',['Adobo'=>32,'Pancit'=>26,'Sinigang'=>18,'Fried chicken'=>15,'Menudo'=>9]]
    ];
    $fast=[
        ['Magbanggit ng kulay ng traffic light.',['Pula'=>45,'Berde'=>33,'Dilaw'=>22]],
        ['Magbanggit ng karaniwang ulam na may sabaw.',['Sinigang'=>36,'Tinola'=>29,'Nilaga'=>20,'Bulalo'=>15]],
        ['Magbanggit ng isang uri ng tinapay.',['Pandesal'=>42,'Tasty'=>25,'Ensaymada'=>18,'Monay'=>15]],
        ['Magbanggit ng isang gamit sa banyo.',['Sabon'=>36,'Toothbrush'=>29,'Shampoo'=>20,'Tuwalya'=>15]],
        ['Magbanggit ng isang bahagi ng motorsiklo.',['Gulong'=>35,'Makina'=>28,'Manibela'=>22,'Upuan'=>15]],
        ['Magbanggit ng isang gulay na berde.',['Kangkong'=>36,'Pechay'=>26,'Ampalaya'=>23,'Repolyo'=>15]],
        ['Magbanggit ng larong pambata sa labas ng bahay.',['Patintero'=>34,'Taguan'=>27,'Tumbang preso'=>23,'Luksong baka'=>16]],
        ['Magbanggit ng pagkaing karaniwang tinitinda sa kanto.',['Fishball'=>36,'Kwek-kwek'=>27,'Isaw'=>22,'Kikiam'=>15]],
        ['Magbanggit ng gamit na makikita sa silid-aralan.',['Pisara'=>36,'Upuan'=>27,'Libro'=>22,'Mesa'=>15]],
        ['Magbanggit ng inuming malamig.',['Tubig'=>37,'Soft drinks'=>29,'Juice'=>21,'Iced tea'=>13]],
        ['Magbanggit ng isang okasyon na may regalo.',['Pasko'=>40,'Kaarawan'=>32,'Kasal'=>17,'Anniversary'=>11]],
        ['Magbanggit ng bagay na makikita sa opisina.',['Computer'=>39,'Mesa'=>27,'Upuan'=>20,'Printer'=>14]],
        ['Magbanggit ng panghimagas na Pinoy.',['Halo-halo'=>39,'Leche flan'=>28,'Buko pandan'=>20,'Maja blanca'=>13]],
        ['Magbanggit ng karaniwang pampalasa sa pagluluto.',['Asin'=>38,'Toyo'=>28,'Paminta'=>20,'Patis'=>14]],
        ['Magbanggit ng bagay na may gulong.',['Kotse'=>35,'Motorsiklo'=>29,'Bisikleta'=>22,'Bus'=>14]],
        ['Magbanggit ng isang kulay ng damit.',['Itim'=>35,'Puti'=>29,'Asul'=>22,'Pula'=>14]],
        ['Magbanggit ng karaniwang nilalagay sa Christmas tree.',['Christmas balls'=>38,'Ilaw'=>29,'Bituin'=>20,'Ribbon'=>13]],
        ['Magbanggit ng isang gamit sa paglilinis ng bahay.',['Walis'=>38,'Mop'=>27,'Basahan'=>21,'Dustpan'=>14]],
        ['Magbanggit ng lugar kung saan puwedeng mamasyal.',['Mall'=>36,'Beach'=>29,'Park'=>21,'Plaza'=>14]],
        ['Magbanggit ng tunog na naririnig sa kalsada.',['Busina'=>40,'Makina'=>28,'Sirena'=>18,'Usapan ng tao'=>14]]
    ];
    $convert=fn($row)=>['question'=>$row[0],'answers'=>array_map(fn($text,$points)=>['text'=>$text,'points'=>$points],array_keys($row[1]),array_values($row[1]))];
    $original=samples();
    return ['rounds'=>array_merge($original['rounds'],array_map($convert,$regular)),
        'fast'=>array_merge($original['fast'],array_map($convert,$fast))];
}
